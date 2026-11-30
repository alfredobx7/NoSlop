[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [string[]] $Agent,

    [string] $Project = (Get-Location).Path
)

$ErrorActionPreference = 'Stop'
$RepoRoot = $PSScriptRoot
$AllAgents = @('claude', 'codex', 'cursor', 'grok', 'opencode')
$Utf8WithoutBom = New-Object System.Text.UTF8Encoding $false

function Copy-FolderContents {
    param([string] $Source, [string] $Destination)
    New-Item -ItemType Directory -Force -Path $Destination | Out-Null
    Copy-Item -Path (Join-Path $Source '*') -Destination $Destination -Recurse -Force
}

function Write-TextFile {
    param([string] $Path, [string] $Text)
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $Path) | Out-Null
    [System.IO.File]::WriteAllText($Path, $Text, $Utf8WithoutBom)
}

function Add-LineIfMissing {
    param([string] $Path, [string] $Line)
    if (-not (Test-Path -LiteralPath $Path)) {
        Write-TextFile -Path $Path -Text ($Line + "`n")
        return $true
    }

    $reader = New-Object System.IO.StreamReader($Path, $Utf8WithoutBom, $true)
    try {
        $existing = $reader.ReadToEnd()
        $fileEncoding = $reader.CurrentEncoding
    }
    finally {
        $reader.Dispose()
    }
    if ($existing.Contains($Line)) { return $false }

    $newline = if ($existing.Contains("`r`n")) { "`r`n" } else { "`n" }
    $separator = if ($existing.Length -gt 0 -and -not $existing.EndsWith("`n")) { $newline } else { '' }
    [System.IO.File]::AppendAllText($Path, $separator + $Line + $newline, $fileEncoding)
    return $true
}

function Convert-ToOpenCodeSubagent {
    param([string] $Text, [string] $FileName)
    $normalized = $Text -replace "`r`n", "`n"
    $parts = [regex]::Match($normalized, '\A---\n(?<header>.*?)\n---(\n(?<body>.*))?\z', 'Singleline')
    $description = [regex]::Match($parts.Groups['header'].Value, '(?m)^description:[ \t]+[^\s>|].*$').Value
    if (-not $parts.Success -or -not $description) {
        throw "Subagent $FileName needs a frontmatter block with a one-line description. Nothing was installed for this agent."
    }
    return "---`n$description`nmode: subagent`n---`n" + $parts.Groups['body'].Value
}

function Get-OpenCodeSubagents {
    param([string] $Source)
    $converted = @{}
    Get-ChildItem -LiteralPath $Source -Filter '*.md' -File | ForEach-Object {
        $converted[$_.Name] = Convert-ToOpenCodeSubagent -Text ([System.IO.File]::ReadAllText($_.FullName)) -FileName $_.Name
    }
    return $converted
}

function Write-Subagents {
    param([hashtable] $Subagents, [string] $Destination)
    foreach ($fileName in $Subagents.Keys) {
        Write-TextFile -Path (Join-Path $Destination $fileName) -Text $Subagents[$fileName]
    }
}

function Get-InstructionsListing {
    param([string] $ConfigPath, [string] $InstructionsReference)
    try {
        $config = [System.IO.File]::ReadAllText($ConfigPath) | ConvertFrom-Json
    }
    catch {
        return 'unreadable'
    }
    if (@($config.instructions) -contains $InstructionsReference) { return 'listed' }
    return 'missing'
}

function Register-InstructionsInConfig {
    param([string] $AgentRoot, [string[]] $ConfigFiles, [string] $InstructionsReference)
    $existingConfig = $ConfigFiles | ForEach-Object { Join-Path $AgentRoot $_ } |
        Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
    if (-not $existingConfig) {
        $config = "{`n  `"`$schema`": `"https://opencode.ai/config.json`",`n  `"instructions`": [`"$InstructionsReference`"]`n}`n"
        Write-TextFile -Path (Join-Path $AgentRoot $ConfigFiles[0]) -Text $config
        return ", $($ConfigFiles[0]) created"
    }
    $configName = Split-Path -Leaf $existingConfig
    $listing = Get-InstructionsListing -ConfigPath $existingConfig -InstructionsReference $InstructionsReference
    if ($listing -eq 'listed') {
        return ", $configName already up to date"
    }
    if ($listing -eq 'unreadable') {
        return ", $configName NOT changed and could not be read (comments?): check that its `"instructions`" list has `"$InstructionsReference`""
    }
    return ", $configName NOT changed: add `"$InstructionsReference`" to its `"instructions`" list yourself"
}

function Resolve-AgentNames {
    param([string[]] $Requested)
    $names = $Requested -split ',' | ForEach-Object { $_.Trim().ToLowerInvariant() } | Where-Object { $_ }
    $unknown = $names | Where-Object { $_ -notin ($AllAgents + 'all') }
    if ($unknown) {
        throw "Unknown agent: $($unknown -join ', '). Use one or more of: $($AllAgents -join ', '), all."
    }
    if ($names -contains 'all') { return $AllAgents }
    return $names | Select-Object -Unique
}

function Install-Agent {
    param([string] $Name, [string] $ProjectRoot)

    $target = Import-PowerShellDataFile -Path (Join-Path $RepoRoot "$Name/target.psd1")
    $agentRoot = Join-Path $ProjectRoot $target.Folder
    $subagentSource = Join-Path $RepoRoot 'agents'
    $subagentDestination = Join-Path $agentRoot 'agents'
    $openCodeSubagents = $null
    if ($target.SubagentFormat -eq 'opencode') {
        $openCodeSubagents = Get-OpenCodeSubagents -Source $subagentSource
    }

    Copy-FolderContents -Source (Join-Path $RepoRoot 'skills') -Destination (Join-Path $agentRoot 'skills')
    Copy-FolderContents -Source (Join-Path $RepoRoot 'docs') -Destination (Join-Path $agentRoot 'docs')
    if ($null -ne $openCodeSubagents) {
        Write-Subagents -Subagents $openCodeSubagents -Destination $subagentDestination
    }
    else {
        Copy-FolderContents -Source $subagentSource -Destination $subagentDestination
    }

    $instructions = [System.IO.File]::ReadAllText((Join-Path $RepoRoot 'instructions/personal-instructions.md'))
    Write-TextFile -Path (Join-Path $agentRoot $target.InstructionsPath) -Text ($target.InstructionsHeader + $instructions)

    $agentsMdNote = ''
    if ($target.AgentsMdLine) {
        $added = Add-LineIfMissing -Path (Join-Path $ProjectRoot 'AGENTS.md') -Line $target.AgentsMdLine
        $agentsMdNote = if ($added) { ', AGENTS.md updated' } else { ', AGENTS.md already up to date' }
    }

    $configNote = ''
    if ($target.ConfigFiles) {
        $configNote = Register-InstructionsInConfig -AgentRoot $agentRoot -ConfigFiles $target.ConfigFiles `
            -InstructionsReference "$($target.Folder)/$($target.InstructionsPath)"
    }

    Write-Host ("{0,-12} -> {1}{2}{3}" -f $target.DisplayName, $agentRoot, $agentsMdNote, $configNote)
}

function Test-IsSkillsRepository {
    param([string] $Folder)
    $markers = @('install.ps1', 'skills-lock.json', 'instructions/personal-instructions.md')
    $missing = $markers | Where-Object { -not (Test-Path -LiteralPath (Join-Path $Folder $_)) }
    return -not $missing
}

function Assert-InstallableFolder {
    param([string] $Folder)
    $target = Get-Item -LiteralPath $Folder
    if ($target.PSProvider.Name -ne 'FileSystem') {
        throw "The target $Folder is not a folder on disk. Go to your project folder first, or name it with -Project."
    }
    $current = $target
    while ($current) {
        if (Test-IsSkillsRepository -Folder $current.FullName) {
            throw "The target folder $($target.FullName) is inside the Skills repository ($($current.FullName)). Go to your project folder first, or name it with -Project."
        }
        $current = $current.Parent
    }
}

$selectedAgents = Resolve-AgentNames -Requested $Agent
$projectPath = $Project.Trim().TrimEnd('"')
if (-not (Test-Path -LiteralPath $projectPath -PathType Container)) {
    throw "Project folder not found: $projectPath"
}
$projectRoot = (Resolve-Path -LiteralPath $projectPath).ProviderPath
Assert-InstallableFolder -Folder $projectRoot
Write-Host "Installing into $projectRoot"

foreach ($name in $selectedAgents) {
    Install-Agent -Name $name -ProjectRoot $projectRoot
}
Write-Host 'Done. Start a new agent session in the project to load the changes.'

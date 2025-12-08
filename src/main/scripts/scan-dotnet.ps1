# Scan for installed .NET versions
# Returns JSON array of .NET installations

$dotnetVersions = @()

try {
    # .NET Framework
    $ndpKey = 'HKLM:\SOFTWARE\Microsoft\NET Framework Setup\NDP\v4\Full'
    if (Test-Path $ndpKey) {
        $release = (Get-ItemProperty $ndpKey -ErrorAction SilentlyContinue).Release
        $version = switch ($release) {
            { $_ -ge 533320 } { '4.8.1' }
            { $_ -ge 528040 } { '4.8' }
            { $_ -ge 461808 } { '4.7.2' }
            { $_ -ge 461308 } { '4.7.1' }
            { $_ -ge 460798 } { '4.7' }
            { $_ -ge 394802 } { '4.6.2' }
            { $_ -ge 394254 } { '4.6.1' }
            default { '4.6+' }
        }
        $dotnetVersions += @{ 
            Name = '.NET Framework'
            Version = $version
            Type = 'Framework' 
        }
    }
    
    # .NET Core / .NET 5+
    try {
        $dotnetList = & dotnet --list-runtimes 2>$null
        foreach ($line in $dotnetList) {
            if ($line -match 'Microsoft\.NETCore\.App (\d+\.\d+\.\d+)') {
                $dotnetVersions += @{ 
                    Name = '.NET Runtime'
                    Version = $Matches[1]
                    Type = 'Core' 
                }
            }
            if ($line -match 'Microsoft\.WindowsDesktop\.App (\d+\.\d+\.\d+)') {
                $dotnetVersions += @{ 
                    Name = '.NET Desktop Runtime'
                    Version = $Matches[1]
                    Type = 'Desktop' 
                }
            }
        }
    } catch {
        # dotnet not installed
    }
} catch {
    # Ignore errors
}

$dotnetVersions | ConvertTo-Json -Depth 2

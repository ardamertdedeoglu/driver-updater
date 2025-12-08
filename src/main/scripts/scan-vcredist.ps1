# Scan for installed Visual C++ Redistributables
# Returns JSON array of VC++ installations

$vcredists = @()

try {
    $uninstallPaths = @(
        'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall',
        'HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall'
    )
    
    foreach ($path in $uninstallPaths) {
        if (Test-Path $path) {
            Get-ChildItem $path -ErrorAction SilentlyContinue | ForEach-Object {
                $props = Get-ItemProperty $_.PSPath -ErrorAction SilentlyContinue
                $displayName = $props.DisplayName
                $displayVersion = $props.DisplayVersion
                
                if ($displayName -like '*Visual C++*Redistributable*') {
                    $is64 = $displayName -like '*x64*'
                    $year = 'Unknown'
                    if ($displayName -match '(20\d{2})') {
                        $year = $Matches[1]
                    }
                    
                    $vcredists += @{
                        Name = $displayName
                        Version = $displayVersion
                        Year = $year
                        Is64Bit = $is64
                    }
                }
            }
        }
    }
} catch {
    # Ignore errors
}

$vcredists | Sort-Object Year -Descending | ConvertTo-Json -Depth 2

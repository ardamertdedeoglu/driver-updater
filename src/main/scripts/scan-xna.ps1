# Scan for installed Microsoft XNA Framework
# Returns JSON array of XNA installations

$xnaVersions = @()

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
                
                if ($displayName -like '*XNA*') {
                    $xnaVersions += @{
                        Name = $displayName
                        Version = $displayVersion
                    }
                }
            }
        }
    }
} catch {
    # Ignore errors
}

$xnaVersions | ConvertTo-Json -Depth 2

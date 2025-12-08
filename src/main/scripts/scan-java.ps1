# Scan for installed Java versions
# Returns JSON array of Java installations

$javaInstalls = @()

try {
    $javaKeys = @(
        'HKLM:\SOFTWARE\JavaSoft\Java Runtime Environment',
        'HKLM:\SOFTWARE\JavaSoft\JRE',
        'HKLM:\SOFTWARE\JavaSoft\Java Development Kit',
        'HKLM:\SOFTWARE\WOW6432Node\JavaSoft\Java Runtime Environment',
        'HKLM:\SOFTWARE\WOW6432Node\JavaSoft\JRE'
    )
    
    foreach ($keyPath in $javaKeys) {
        if (Test-Path $keyPath) {
            $versions = Get-ChildItem $keyPath -ErrorAction SilentlyContinue
            foreach ($version in $versions) {
                $javaHome = (Get-ItemProperty $version.PSPath -ErrorAction SilentlyContinue).JavaHome
                if ($javaHome -and (Test-Path $javaHome)) {
                    $is64 = $keyPath -notlike '*WOW6432Node*'
                    $javaInstalls += @{
                        Version = $version.PSChildName
                        Path = $javaHome
                        Is64Bit = $is64
                        Type = if ($keyPath -like '*JDK*') { 'JDK' } else { 'JRE' }
                    }
                }
            }
        }
    }
} catch {
    # Ignore errors
}

$javaInstalls | ConvertTo-Json -Depth 2

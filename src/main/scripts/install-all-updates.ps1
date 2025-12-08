# Install all pending driver updates from Windows Update
# This script downloads and installs all available driver updates

try {
    $UpdateSession = New-Object -ComObject Microsoft.Update.Session
    $UpdateSearcher = $UpdateSession.CreateUpdateSearcher()
    
    # Search for driver updates
    $SearchResult = $UpdateSearcher.Search("IsInstalled=0 and Type='Driver'")
    
    if ($SearchResult.Updates.Count -eq 0) {
        @{
            Success = $true
            Installed = 0
            Failed = 0
            RebootRequired = $false
            Message = "No updates to install"
        } | ConvertTo-Json
        exit
    }
    
    $UpdatesToInstall = New-Object -ComObject Microsoft.Update.UpdateColl
    
    foreach ($Update in $SearchResult.Updates) {
        # Accept EULA if needed
        if ($Update.EulaAccepted -eq $false) {
            $Update.AcceptEula()
        }
        $UpdatesToInstall.Add($Update) | Out-Null
    }
    
    # Download updates
    $Downloader = $UpdateSession.CreateUpdateDownloader()
    $Downloader.Updates = $UpdatesToInstall
    $DownloadResult = $Downloader.Download()
    
    # Install updates
    $Installer = $UpdateSession.CreateUpdateInstaller()
    $Installer.Updates = $UpdatesToInstall
    $InstallResult = $Installer.Install()
    
    $installed = 0
    $failed = 0
    $titles = @()
    
    for ($i = 0; $i -lt $UpdatesToInstall.Count; $i++) {
        $updateResult = $InstallResult.GetUpdateResult($i)
        if ($updateResult.ResultCode -eq 2) {
            $installed++
            $titles += $UpdatesToInstall.Item($i).Title
        } else {
            $failed++
        }
    }
    
    @{
        Success = ($InstallResult.ResultCode -eq 2)
        Installed = $installed
        Failed = $failed
        RebootRequired = $InstallResult.RebootRequired
        InstalledTitles = $titles
    } | ConvertTo-Json -Depth 2
} catch {
    @{
        Success = $false
        Installed = 0
        Failed = 0
        Error = $_.Exception.Message
        RebootRequired = $false
    } | ConvertTo-Json -Depth 2
}

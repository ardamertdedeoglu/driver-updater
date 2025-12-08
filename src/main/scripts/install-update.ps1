# Install a specific Windows Update by UpdateID
# Usage: powershell -ExecutionPolicy Bypass -File install-update.ps1 -UpdateId "your-update-id"

param(
    [Parameter(Mandatory=$true)]
    [string]$UpdateId
)

try {
    $UpdateSession = New-Object -ComObject Microsoft.Update.Session
    $UpdateSearcher = $UpdateSession.CreateUpdateSearcher()
    
    # Find the specific update
    $SearchResult = $UpdateSearcher.Search("UpdateID='$UpdateId'")
    
    if ($SearchResult.Updates.Count -eq 0) {
        throw "Update not found: $UpdateId"
    }
    
    $Update = $SearchResult.Updates.Item(0)
    
    # Accept EULA if needed
    if ($Update.EulaAccepted -eq $false) {
        $Update.AcceptEula()
    }
    
    $UpdatesToInstall = New-Object -ComObject Microsoft.Update.UpdateColl
    $UpdatesToInstall.Add($Update) | Out-Null
    
    # Download the update
    $Downloader = $UpdateSession.CreateUpdateDownloader()
    $Downloader.Updates = $UpdatesToInstall
    $DownloadResult = $Downloader.Download()
    
    if ($DownloadResult.ResultCode -ne 2) {
        throw "Download failed with code: $($DownloadResult.ResultCode)"
    }
    
    # Install the update
    $Installer = $UpdateSession.CreateUpdateInstaller()
    $Installer.Updates = $UpdatesToInstall
    $InstallResult = $Installer.Install()
    
    @{
        Success = ($InstallResult.ResultCode -eq 2)
        RebootRequired = $InstallResult.RebootRequired
        ResultCode = $InstallResult.ResultCode
        Message = switch ($InstallResult.ResultCode) {
            0 { "Not Started" }
            1 { "In Progress" }
            2 { "Succeeded" }
            3 { "Succeeded With Errors" }
            4 { "Failed" }
            5 { "Aborted" }
            default { "Unknown" }
        }
    } | ConvertTo-Json
} catch {
    @{
        Success = $false
        Error = $_.Exception.Message
        RebootRequired = $false
    } | ConvertTo-Json
}

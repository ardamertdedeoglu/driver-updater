# Get Windows Update driver updates
# This script searches for available driver updates via Windows Update Agent

try {
    $UpdateSession = New-Object -ComObject Microsoft.Update.Session
    $UpdateSearcher = $UpdateSession.CreateUpdateSearcher()
    
    # Search for driver updates that are not installed
    $SearchResult = $UpdateSearcher.Search("IsInstalled=0 and Type='Driver'")
    
    $drivers = @()
    
    foreach ($Update in $SearchResult.Updates) {
        $category = ""
        foreach ($cat in $Update.Categories) {
            if ($cat.Name -like "*Driver*") {
                $category = $cat.Name
                break
            }
        }
        
        $drivers += @{
            UpdateId = $Update.Identity.UpdateID
            Title = $Update.Title
            Description = $Update.Description
            DriverClass = $category
            DriverManufacturer = $Update.DriverManufacturer
            DriverModel = $Update.DriverModel
            DriverProvider = $Update.DriverProvider
            DriverVerDate = if ($Update.DriverVerDate) { $Update.DriverVerDate.ToString("yyyy-MM-dd") } else { "" }
            IsMandatory = $Update.IsMandatory
            IsDownloaded = $Update.IsDownloaded
            MaxDownloadSize = $Update.MaxDownloadSize
        }
    }
    
    @{
        Success = $true
        Drivers = $drivers
        Count = $drivers.Count
    } | ConvertTo-Json -Depth 3
} catch {
    @{
        Success = $false
        Error = $_.Exception.Message
        Drivers = @()
        Count = 0
    } | ConvertTo-Json -Depth 3
}

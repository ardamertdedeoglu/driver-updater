# Get Windows Update history for driver updates
# This script retrieves the history of driver update installations

try {
    $UpdateSession = New-Object -ComObject Microsoft.Update.Session
    $UpdateSearcher = $UpdateSession.CreateUpdateSearcher()
    
    $HistoryCount = $UpdateSearcher.GetTotalHistoryCount()
    
    if ($HistoryCount -eq 0) {
        @() | ConvertTo-Json
        exit
    }
    
    $History = $UpdateSearcher.QueryHistory(0, [Math]::Min($HistoryCount, 100))
    
    $driverHistory = @()
    
    foreach ($Entry in $History) {
        # Check if this is a driver update by checking categories
        $isDriver = $false
        foreach ($cat in $Entry.Categories) {
            if ($cat.Name -like "*Driver*") {
                $isDriver = $true
                break
            }
        }
        
        if ($isDriver) {
            $driverHistory += @{
                Title = $Entry.Title
                Date = $Entry.Date.ToString("yyyy-MM-dd HH:mm")
                Operation = switch ($Entry.Operation) {
                    1 { "Install" }
                    2 { "Uninstall" }
                    default { "Unknown" }
                }
                ResultCode = switch ($Entry.ResultCode) {
                    0 { "NotStarted" }
                    1 { "InProgress" }
                    2 { "Succeeded" }
                    3 { "SucceededWithErrors" }
                    4 { "Failed" }
                    5 { "Aborted" }
                    default { "Unknown" }
                }
                UpdateID = $Entry.UpdateIdentity.UpdateID
            }
        }
    }
    
    # Return top 50 driver updates
    $driverHistory | Select-Object -First 50 | ConvertTo-Json -Depth 2
} catch {
    @() | ConvertTo-Json
}

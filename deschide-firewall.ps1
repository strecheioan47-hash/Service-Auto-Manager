New-NetFirewallRule -DisplayName "Tuscia Motors Dev" -Direction Inbound -Protocol TCP -LocalPort 3000,5000 -Action Allow
Write-Host ""
Write-Host "Gata! Regula de firewall a fost adaugata." -ForegroundColor Green

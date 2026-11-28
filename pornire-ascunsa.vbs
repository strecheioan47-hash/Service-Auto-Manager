' Porneste Tuscia Motors fara fereastra neagra de terminal.
' O scurtatura catre acest fisier se afla in folderul Startup al Windows.
Set fso = CreateObject("Scripting.FileSystemObject")
folder = fso.GetParentFolderName(WScript.ScriptFullName)
CreateObject("WScript.Shell").Run """" & folder & "\pornire-tuscia.cmd""", 0, False

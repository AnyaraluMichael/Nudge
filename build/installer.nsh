; Close any running copy first, including the ones from when the app was called Nudge
!macro customInit
  nsExec::Exec 'taskkill /F /IM Nudge.exe'
  nsExec::Exec 'taskkill /F /IM Guru.exe'
  Sleep 800
!macroend
!macro customInstall
  Delete "$DESKTOP\Nudge.lnk"
  Delete "$SMPROGRAMS\Nudge.lnk"
!macroend

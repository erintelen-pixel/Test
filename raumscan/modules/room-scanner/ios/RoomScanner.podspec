Pod::Spec.new do |s|
  s.name           = 'RoomScanner'
  s.version        = '1.0.0'
  s.summary        = 'LiDAR-Raumscan mit Apple RoomPlan für RaumScan'
  s.description    = 'Stellt RoomCaptureView (Ein- und Mehrraum-Scan), USDZ-Export und PDF-Rendering bereit.'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = {
    :ios => '17.0'
  }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'RoomPlan', 'ARKit', 'PDFKit'

  # Swift/Objective-C compatibility
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
end

import UIKit
import React
import React_RCTAppDelegate
import ReactAppDependencyProvider

@main
class AppDelegate: UIResponder, UIApplicationDelegate {
  var window: UIWindow?

  var reactNativeDelegate: ReactNativeDelegate?
  var reactNativeFactory: RCTReactNativeFactory?

  func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    let delegate = ReactNativeDelegate()
    let factory = RCTReactNativeFactory(delegate: delegate)
    delegate.dependencyProvider = RCTAppDependencyProvider()

    reactNativeDelegate = delegate
    reactNativeFactory = factory

    window = UIWindow(frame: UIScreen.main.bounds)

    factory.startReactNative(
      withModuleName: "MangaHolic",
      in: window,
      launchOptions: launchOptions
    )

    return true
  }
}

class ReactNativeDelegate: RCTDefaultReactNativeFactoryDelegate {
  // Tanpa ini layar putih polos muncul di antara launch screen dan layar pertama.
  // Ditaruh di belakang, bukan sebagai `loadingView`: React Native membuang
  // `loadingView` begitu surface jalan, sebelum ada yang digambar.
  override func customize(_ rootView: RCTRootView) {
    super.customize(rootView)
    guard let splash = UIStoryboard(name: "LaunchScreen", bundle: nil)
      .instantiateInitialViewController()?.view else { return }
    splash.frame = rootView.bounds
    splash.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    rootView.addSubview(splash)
  }

  override func sourceURL(for bridge: RCTBridge) -> URL? {
    self.bundleURL()
  }

  override func bundleURL() -> URL? {
#if DEBUG
    RCTBundleURLProvider.sharedSettings().jsBundleURL(forBundleRoot: "index")
#else
    Bundle.main.url(forResource: "main", withExtension: "jsbundle")
#endif
  }
}

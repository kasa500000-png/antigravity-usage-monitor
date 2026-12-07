import ActivityKit
import Foundation
import React

@objc(UsageLiveActivityModule)
class UsageLiveActivityModule: NSObject {
  @objc static func requiresMainQueueSetup() -> Bool {
    return false
  }

  @objc
  func isSupported(
    _ resolve: RCTPromiseResolveBlock,
    rejecter reject: RCTPromiseRejectBlock
  ) {
    if #available(iOS 16.2, *) {
      resolve(ActivityAuthorizationInfo().areActivitiesEnabled)
    } else {
      resolve(false)
    }
  }

  @objc
  func startOrUpdate(
    _ payload: NSDictionary,
    resolver resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    guard #available(iOS 16.2, *) else {
      resolve(["supported": false])
      return
    }
    guard ActivityAuthorizationInfo().areActivitiesEnabled else {
      resolve(["supported": false, "reason": "disabled"])
      return
    }

    let planTier = (payload["planTier"] as? String) ?? "pro"
    let state = UsageActivityAttributes.ContentState(
      usedPercent: (payload["usedPercent"] as? Double) ?? 0,
      remainingPercent: (payload["remainingPercent"] as? Double) ?? 100,
      resetText: (payload["resetText"] as? String) ?? "대기 중",
      modelLabel: (payload["modelLabel"] as? String) ?? "Gemini",
      sourceLabel: (payload["sourceLabel"] as? String) ?? "로컬 추정",
      statusLevel: (payload["statusLevel"] as? String) ?? "ok"
    )

    Task {
      if let existing = Activity<UsageActivityAttributes>.activities.first {
        await existing.update(ActivityContent(state: state, staleDate: Date().addingTimeInterval(600)))
        resolve(["supported": true, "activityId": existing.id])
      } else {
        do {
          let attrs = UsageActivityAttributes(planTier: planTier)
          let activity = try Activity.request(
            attributes: attrs,
            content: ActivityContent(state: state, staleDate: Date().addingTimeInterval(600)),
            pushType: nil
          )
          resolve(["supported": true, "activityId": activity.id])
        } catch {
          reject("LIVE_ACTIVITY_ERROR", error.localizedDescription, error)
        }
      }
    }
  }

  @objc
  func end(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    guard #available(iOS 16.2, *) else {
      resolve(false)
      return
    }
    Task {
      for activity in Activity<UsageActivityAttributes>.activities {
        await activity.end(nil, dismissalPolicy: .immediate)
      }
      resolve(true)
    }
  }
}

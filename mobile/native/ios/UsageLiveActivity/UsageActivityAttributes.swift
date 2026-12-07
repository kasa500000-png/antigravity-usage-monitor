import ActivityKit
import Foundation

@available(iOS 16.2, *)
public struct UsageActivityAttributes: ActivityAttributes {
  public struct ContentState: Codable, Hashable {
    public var usedPercent: Double
    public var remainingPercent: Double
    public var resetText: String
    public var modelLabel: String
    public var sourceLabel: String
    public var statusLevel: String

    public init(
      usedPercent: Double,
      remainingPercent: Double,
      resetText: String,
      modelLabel: String,
      sourceLabel: String,
      statusLevel: String
    ) {
      self.usedPercent = usedPercent
      self.remainingPercent = remainingPercent
      self.resetText = resetText
      self.modelLabel = modelLabel
      self.sourceLabel = sourceLabel
      self.statusLevel = statusLevel
    }
  }

  public var planTier: String

  public init(planTier: String) {
    self.planTier = planTier
  }
}

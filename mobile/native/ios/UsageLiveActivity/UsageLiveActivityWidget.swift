import ActivityKit
import SwiftUI
import WidgetKit

@available(iOS 16.2, *)
struct UsageLiveActivityWidget: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: UsageActivityAttributes.self) { context in
      let tintColor = statusColor(context.state.statusLevel)
      VStack(alignment: .leading, spacing: 8) {
        HStack {
          Text("Antigravity")
            .font(.caption.bold())
            .foregroundColor(.secondary)
          Spacer()
          Text(context.state.sourceLabel)
            .font(.caption2)
            .foregroundColor(.secondary)
        }

        HStack(alignment: .firstTextBaseline) {
          Text("남음 \(Int(context.state.remainingPercent.rounded()))%")
            .font(.title2.bold())
            .foregroundColor(tintColor)
          Spacer()
          Text("사용 \(Int(context.state.usedPercent.rounded()))%")
            .font(.subheadline.weight(.semibold))
        }

        ProgressView(value: min(max(context.state.usedPercent / 100.0, 0), 1))
          .tint(tintColor)

        HStack {
          Text("리셋: \(context.state.resetText)")
            .font(.caption)
            .foregroundColor(.secondary)
          Spacer()
          Text(context.state.modelLabel)
            .font(.caption)
            .foregroundColor(.secondary)
        }
      }
      .padding(14)
      .activityBackgroundTint(Color(red: 0.07, green: 0.1, blue: 0.15))
      .activitySystemActionForegroundColor(.white)
    } dynamicIsland: { context in
      let tintColor = statusColor(context.state.statusLevel)
      return DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          Text("남음 \(Int(context.state.remainingPercent.rounded()))%")
            .font(.headline.bold())
            .foregroundColor(tintColor)
        }
        DynamicIslandExpandedRegion(.trailing) {
          Text("리셋 \(context.state.resetText)")
            .font(.caption)
            .foregroundColor(.secondary)
        }
        DynamicIslandExpandedRegion(.bottom) {
          VStack(spacing: 6) {
            ProgressView(value: min(max(context.state.usedPercent / 100.0, 0), 1))
              .tint(tintColor)
            HStack {
              Text("사용 \(Int(context.state.usedPercent.rounded()))%")
                .font(.caption2)
              Spacer()
              Text(context.state.modelLabel)
                .font(.caption2)
                .foregroundColor(.secondary)
            }
          }
        }
      } compactLeading: {
        Text("AGY")
          .font(.caption2.bold())
          .foregroundColor(.blue)
      } compactTrailing: {
        Text("\(Int(context.state.remainingPercent.rounded()))%")
          .font(.caption2.bold())
          .foregroundColor(tintColor)
      } minimal: {
        Text("\(Int(context.state.remainingPercent.rounded()))%")
          .font(.caption2.bold())
          .foregroundColor(tintColor)
      }
    }
  }

  private func statusColor(_ level: String) -> Color {
    switch level {
    case "critical":
      return .red
    case "warning":
      return .orange
    default:
      return .green
    }
  }
}

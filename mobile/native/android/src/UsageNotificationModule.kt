package com.example.antigravitymonitor

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.os.Build
import android.view.View
import android.widget.RemoteViews
import androidx.core.app.NotificationCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import org.json.JSONArray
import org.json.JSONObject
import java.lang.ref.WeakReference

class UsageNotificationModule(reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  init {
    activeContextRef = WeakReference(reactContext)
  }

  override fun getName(): String = "UsageNotificationModule"

  @ReactMethod
  fun showDualUsageNotification(
    fiveHourRemain: Int,
    fiveHourReset: String,
    weeklyRemain: Int,
    weeklyReset: String,
    activeModel: String,
    sourceLabel: String,
    promise: Promise
  ) {
    try {
      val singleAgent = JSONObject().apply {
        put("id", "antigravity")
        put("name", "Antigravity")
        put("shortName", "AGY")
        put("planTierLabel", "PRO")
        put("primaryLabel", "5시간 남음")
        put("primaryRemaining", fiveHourRemain.coerceIn(0, 100))
        put("hasFiveHourQuota", true)
        put("fiveHourRemaining", fiveHourRemain.coerceIn(0, 100))
        put("fiveHourResetText", fiveHourReset)
        put("hasWeeklyQuota", true)
        put("weeklyRemaining", weeklyRemain.coerceIn(0, 100))
        put("weeklyResetText", weeklyReset)
        put("activeModel", activeModel)
        put("sourceLabel", sourceLabel)
      }
      val payload = JSONObject().apply {
        put("title", "5시간 남음 ${fiveHourRemain.coerceIn(0, 100)}% · 주간 남음 ${weeklyRemain.coerceIn(0, 100)}%")
        put("body", "$activeModel · 5h 리셋 $fiveHourReset")
        put("minRemaining", minOf(fiveHourRemain, weeklyRemain).coerceIn(0, 100))
        put("agents", JSONArray().put(singleAgent))
      }
      displayFromPayload(payload)
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("USAGE_NOTIF_ERR", e.message, e)
    }
  }

  @ReactMethod
  fun showMultiAgentUsageNotification(payloadJson: String, promise: Promise) {
    try {
      val payload = JSONObject(payloadJson)
      displayFromPayload(payload)
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("USAGE_NOTIF_ERR", e.message, e)
    }
  }

  @ReactMethod
  fun cancelDualUsageNotification(promise: Promise) {
    try {
      val nm = reactApplicationContext.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      nm.cancel(NOTIFICATION_ID)
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("USAGE_NOTIF_CANCEL_ERR", e.message, e)
    }
  }

  private fun displayFromPayload(payload: JSONObject) {
    val context = reactApplicationContext
    val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    ensureChannel(nm)

    val pkgName = context.packageName
    val agents = payload.optJSONArray("agents") ?: JSONArray()
    val isMultiAgent = agents.length() > 1

    val collapsed = RemoteViews(pkgName, R.layout.notification_usage_collapsed)
    val expanded = RemoteViews(pkgName, R.layout.notification_usage_expanded)

    if (!isMultiAgent) {
      val a0 = if (agents.length() == 1) agents.optJSONObject(0) else JSONObject()
      val fhPct = (a0?.optInt("fiveHourRemaining", a0.optInt("primaryRemaining", 100)) ?: 100).coerceIn(0, 100)
      val wkPct = (a0?.optInt("weeklyRemaining", fhPct) ?: fhPct).coerceIn(0, 100)
      val fhReset = a0?.optString("fiveHourResetText", "-") ?: "-"
      val wkReset = a0?.optString("weeklyResetText", "-") ?: "-"
      val model = a0?.optString("activeModel", "Gemini") ?: "Gemini"
      val sourceLabel = a0?.optString("sourceLabel", "CLI 공식 쿼터") ?: "CLI 공식 쿼터"

      collapsed.setViewVisibility(R.id.collapsed_single_container, View.VISIBLE)
      collapsed.setViewVisibility(R.id.collapsed_multi_container, View.GONE)

      collapsed.setTextViewText(R.id.collapsed_left_label, "5시간 남음")
      collapsed.setTextViewText(R.id.collapsed_left_pct, "${fhPct}%")
      collapsed.setTextColor(R.id.collapsed_left_pct, resolveAccentColor(fhPct))
      applyProgressBar(
        collapsed,
        R.id.collapsed_bar_left_ok,
        R.id.collapsed_bar_left_warn,
        R.id.collapsed_bar_left_crit,
        fhPct
      )

      collapsed.setTextViewText(R.id.collapsed_right_label, "주간 남음")
      collapsed.setTextViewText(R.id.collapsed_right_pct, "${wkPct}%")
      collapsed.setTextColor(R.id.collapsed_right_pct, resolveAccentColor(wkPct))
      applyProgressBar(
        collapsed,
        R.id.collapsed_bar_right_ok,
        R.id.collapsed_bar_right_warn,
        R.id.collapsed_bar_right_crit,
        wkPct
      )

      expanded.setViewVisibility(R.id.expanded_agent1_header, View.GONE)
      expanded.setViewVisibility(R.id.expanded_agent2_block, View.GONE)

      expanded.setViewVisibility(R.id.expanded_agent1_5h_block, View.VISIBLE)
      expanded.setTextViewText(R.id.expanded_agent1_5h_pct, "${fhPct}%")
      expanded.setTextColor(R.id.expanded_agent1_5h_pct, resolveAccentColor(fhPct))
      expanded.setTextViewText(R.id.expanded_agent1_5h_reset, "리셋 $fhReset")
      applyProgressBar(
        expanded,
        R.id.expanded_bar_a1_5h_ok,
        R.id.expanded_bar_a1_5h_warn,
        R.id.expanded_bar_a1_5h_crit,
        fhPct
      )

      expanded.setViewVisibility(R.id.expanded_agent1_weekly_block, View.VISIBLE)
      expanded.setTextViewText(R.id.expanded_agent1_weekly_pct, "${wkPct}%")
      expanded.setTextColor(R.id.expanded_agent1_weekly_pct, resolveAccentColor(wkPct))
      expanded.setTextViewText(R.id.expanded_agent1_weekly_reset, "리셋 $wkReset")
      applyProgressBar(
        expanded,
        R.id.expanded_bar_a1_weekly_ok,
        R.id.expanded_bar_a1_weekly_warn,
        R.id.expanded_bar_a1_weekly_crit,
        wkPct
      )
      expanded.setTextViewText(R.id.expanded_footer, "$model · $sourceLabel")
    } else {
      val a0 = agents.optJSONObject(0) ?: JSONObject()
      val a1 = agents.optJSONObject(1) ?: JSONObject()

      collapsed.setViewVisibility(R.id.collapsed_single_container, View.GONE)
      collapsed.setViewVisibility(R.id.collapsed_multi_container, View.VISIBLE)

      bindAgentCollapsedColumn(
        views = collapsed,
        agent = a0,
        titleId = R.id.collapsed_a1_title,
        fiveHourColId = R.id.collapsed_a1_5h_col,
        fiveHourLabelId = R.id.collapsed_a1_5h_label,
        fiveHourPctId = R.id.collapsed_a1_5h_pct,
        fiveHourOkId = R.id.collapsed_bar_a1_5h_ok,
        fiveHourWarnId = R.id.collapsed_bar_a1_5h_warn,
        fiveHourCritId = R.id.collapsed_bar_a1_5h_crit,
        subGapId = R.id.collapsed_a1_sub_gap,
        weeklyColId = R.id.collapsed_a1_weekly_col,
        weeklyLabelId = R.id.collapsed_a1_weekly_label,
        weeklyPctId = R.id.collapsed_a1_weekly_pct,
        weeklyOkId = R.id.collapsed_bar_a1_weekly_ok,
        weeklyWarnId = R.id.collapsed_bar_a1_weekly_warn,
        weeklyCritId = R.id.collapsed_bar_a1_weekly_crit
      )

      bindAgentCollapsedColumn(
        views = collapsed,
        agent = a1,
        titleId = R.id.collapsed_a2_title,
        fiveHourColId = R.id.collapsed_a2_5h_col,
        fiveHourLabelId = R.id.collapsed_a2_5h_label,
        fiveHourPctId = R.id.collapsed_a2_5h_pct,
        fiveHourOkId = R.id.collapsed_bar_a2_5h_ok,
        fiveHourWarnId = R.id.collapsed_bar_a2_5h_warn,
        fiveHourCritId = R.id.collapsed_bar_a2_5h_crit,
        subGapId = R.id.collapsed_a2_sub_gap,
        weeklyColId = R.id.collapsed_a2_weekly_col,
        weeklyLabelId = R.id.collapsed_a2_weekly_label,
        weeklyPctId = R.id.collapsed_a2_weekly_pct,
        weeklyOkId = R.id.collapsed_bar_a2_weekly_ok,
        weeklyWarnId = R.id.collapsed_bar_a2_weekly_warn,
        weeklyCritId = R.id.collapsed_bar_a2_weekly_crit
      )

      expanded.setViewVisibility(R.id.expanded_agent1_header, View.VISIBLE)
      bindAgentExpandedSection(
        views = expanded,
        agent = a0,
        titleId = R.id.expanded_agent1_title,
        metaId = R.id.expanded_agent1_meta,
        fiveHourBlockId = R.id.expanded_agent1_5h_block,
        fiveHourPctId = R.id.expanded_agent1_5h_pct,
        fiveHourResetId = R.id.expanded_agent1_5h_reset,
        fiveHourOkId = R.id.expanded_bar_a1_5h_ok,
        fiveHourWarnId = R.id.expanded_bar_a1_5h_warn,
        fiveHourCritId = R.id.expanded_bar_a1_5h_crit,
        weeklyBlockId = R.id.expanded_agent1_weekly_block,
        weeklyPctId = R.id.expanded_agent1_weekly_pct,
        weeklyResetId = R.id.expanded_agent1_weekly_reset,
        weeklyOkId = R.id.expanded_bar_a1_weekly_ok,
        weeklyWarnId = R.id.expanded_bar_a1_weekly_warn,
        weeklyCritId = R.id.expanded_bar_a1_weekly_crit
      )

      expanded.setViewVisibility(R.id.expanded_agent2_block, View.VISIBLE)
      bindAgentExpandedSection(
        views = expanded,
        agent = a1,
        titleId = R.id.expanded_agent2_title,
        metaId = R.id.expanded_agent2_meta,
        fiveHourBlockId = R.id.expanded_agent2_5h_block,
        fiveHourPctId = R.id.expanded_agent2_5h_pct,
        fiveHourResetId = R.id.expanded_agent2_5h_reset,
        fiveHourOkId = R.id.expanded_bar_a2_5h_ok,
        fiveHourWarnId = R.id.expanded_bar_a2_5h_warn,
        fiveHourCritId = R.id.expanded_bar_a2_5h_crit,
        weeklyBlockId = R.id.expanded_agent2_weekly_block,
        weeklyPctId = R.id.expanded_agent2_weekly_pct,
        weeklyResetId = R.id.expanded_agent2_weekly_reset,
        weeklyOkId = R.id.expanded_bar_a2_weekly_ok,
        weeklyWarnId = R.id.expanded_bar_a2_weekly_warn,
        weeklyCritId = R.id.expanded_bar_a2_weekly_crit
      )

      val footerBody = payload.optString("body", "${agents.length()}개 Agent 실시간 감시 중")
      expanded.setTextViewText(R.id.expanded_footer, footerBody)
    }

    val launchIntent = context.packageManager.getLaunchIntentForPackage(pkgName)
      ?: Intent(context, MainActivity::class.java)
    launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    val contentIntent = PendingIntent.getActivity(
      context,
      101,
      launchIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val refreshIntent = Intent(context, UsageNotificationActionReceiver::class.java).apply {
      action = "${pkgName}.ACTION_USAGE_REFRESH"
    }
    val refreshPending = PendingIntent.getBroadcast(
      context,
      102,
      refreshIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val stopIntent = Intent(context, UsageNotificationActionReceiver::class.java).apply {
      action = "${pkgName}.ACTION_USAGE_STOP"
    }
    val stopPending = PendingIntent.getBroadcast(
      context,
      103,
      stopIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val title = payload.optString("title", "Coding Agent Usage")
    val body = payload.optString("body", "")
    val minRemaining = payload.optInt("minRemaining", 100).coerceIn(0, 100)

    val builder = NotificationCompat.Builder(context, CHANNEL_ID)
      .setSmallIcon(R.drawable.ic_stat_antigravity)
      .setContentTitle(title)
      .setContentText(body)
      .setStyle(NotificationCompat.DecoratedCustomViewStyle())
      .setCustomContentView(collapsed)
      .setCustomBigContentView(expanded)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setAutoCancel(false)
      .setShowWhen(true)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setColor(resolveAccentColor(minRemaining))
      .setPriority(NotificationCompat.PRIORITY_DEFAULT)
      .setContentIntent(contentIntent)
      .addAction(0, "새로고침", refreshPending)
      .addAction(0, "끄기", stopPending)

    nm.notify(NOTIFICATION_ID, builder.build())
  }

  private fun bindAgentCollapsedColumn(
    views: RemoteViews,
    agent: JSONObject,
    titleId: Int,
    fiveHourColId: Int,
    fiveHourLabelId: Int,
    fiveHourPctId: Int,
    fiveHourOkId: Int,
    fiveHourWarnId: Int,
    fiveHourCritId: Int,
    subGapId: Int,
    weeklyColId: Int,
    weeklyLabelId: Int,
    weeklyPctId: Int,
    weeklyOkId: Int,
    weeklyWarnId: Int,
    weeklyCritId: Int
  ) {
    val shortName = agent.optString("shortName", agent.optString("name", "Agent"))
    val tierLabel = agent.optString("planTierLabel", "PRO")
    views.setTextViewText(titleId, "$shortName · $tierLabel")

    val hasFiveHour = agent.optBoolean("hasFiveHourQuota", false) && !agent.isNull("fiveHourRemaining")
    val hasWeekly = agent.optBoolean("hasWeeklyQuota", false) && !agent.isNull("weeklyRemaining")

    if (hasFiveHour && hasWeekly) {
      val fhPct = agent.optInt("fiveHourRemaining", 100).coerceIn(0, 100)
      val wkPct = agent.optInt("weeklyRemaining", 100).coerceIn(0, 100)

      views.setViewVisibility(fiveHourColId, View.VISIBLE)
      views.setViewVisibility(subGapId, View.VISIBLE)
      views.setViewVisibility(weeklyColId, View.VISIBLE)

      views.setTextViewText(fiveHourLabelId, "5h")
      views.setTextViewText(fiveHourPctId, "${fhPct}%")
      views.setTextColor(fiveHourPctId, resolveAccentColor(fhPct))
      applyProgressBar(views, fiveHourOkId, fiveHourWarnId, fiveHourCritId, fhPct)

      views.setTextViewText(weeklyLabelId, "주")
      views.setTextViewText(weeklyPctId, "${wkPct}%")
      views.setTextColor(weeklyPctId, resolveAccentColor(wkPct))
      applyProgressBar(views, weeklyOkId, weeklyWarnId, weeklyCritId, wkPct)
    } else if (hasFiveHour) {
      val fhPct = agent.optInt("fiveHourRemaining", 100).coerceIn(0, 100)
      views.setViewVisibility(fiveHourColId, View.VISIBLE)
      views.setViewVisibility(subGapId, View.GONE)
      views.setViewVisibility(weeklyColId, View.GONE)

      views.setTextViewText(fiveHourLabelId, "5시간 남음")
      views.setTextViewText(fiveHourPctId, "${fhPct}%")
      views.setTextColor(fiveHourPctId, resolveAccentColor(fhPct))
      applyProgressBar(views, fiveHourOkId, fiveHourWarnId, fiveHourCritId, fhPct)
    } else {
      val wkPct = if (hasWeekly) {
        agent.optInt("weeklyRemaining", 100).coerceIn(0, 100)
      } else {
        agent.optInt("primaryRemaining", 100).coerceIn(0, 100)
      }
      views.setViewVisibility(fiveHourColId, View.GONE)
      views.setViewVisibility(subGapId, View.GONE)
      views.setViewVisibility(weeklyColId, View.VISIBLE)

      views.setTextViewText(weeklyLabelId, "주간 남음")
      views.setTextViewText(weeklyPctId, "${wkPct}%")
      views.setTextColor(weeklyPctId, resolveAccentColor(wkPct))
      applyProgressBar(views, weeklyOkId, weeklyWarnId, weeklyCritId, wkPct)
    }
  }

  private fun bindAgentExpandedSection(
    views: RemoteViews,
    agent: JSONObject,
    titleId: Int,
    metaId: Int,
    fiveHourBlockId: Int,
    fiveHourPctId: Int,
    fiveHourResetId: Int,
    fiveHourOkId: Int,
    fiveHourWarnId: Int,
    fiveHourCritId: Int,
    weeklyBlockId: Int,
    weeklyPctId: Int,
    weeklyResetId: Int,
    weeklyOkId: Int,
    weeklyWarnId: Int,
    weeklyCritId: Int
  ) {
    val name = agent.optString("name", "Agent")
    val tierLabel = agent.optString("planTierLabel", "PRO")
    val activeModel = agent.optString("activeModel", "")
    val creditsLabel = agent.optString("creditsLabel", "")
    val metaText = if (creditsLabel.isNotBlank() && creditsLabel != "null") {
      "$activeModel · $creditsLabel"
    } else {
      activeModel
    }

    views.setTextViewText(titleId, "$name · $tierLabel")
    views.setTextViewText(metaId, metaText)

    val hasFiveHour = agent.optBoolean("hasFiveHourQuota", false) && !agent.isNull("fiveHourRemaining")
    if (hasFiveHour) {
      val fhPct = agent.optInt("fiveHourRemaining", 100).coerceIn(0, 100)
      val fhReset = agent.optString("fiveHourResetText", "-")
      views.setViewVisibility(fiveHourBlockId, View.VISIBLE)
      views.setTextViewText(fiveHourPctId, "${fhPct}%")
      views.setTextColor(fiveHourPctId, resolveAccentColor(fhPct))
      views.setTextViewText(fiveHourResetId, "리셋 $fhReset")
      applyProgressBar(views, fiveHourOkId, fiveHourWarnId, fiveHourCritId, fhPct)
    } else {
      views.setViewVisibility(fiveHourBlockId, View.GONE)
    }

    val hasWeekly = agent.optBoolean("hasWeeklyQuota", false) && !agent.isNull("weeklyRemaining")
    if (hasWeekly) {
      val wkPct = agent.optInt("weeklyRemaining", 100).coerceIn(0, 100)
      val wkReset = agent.optString("weeklyResetText", "-")
      views.setViewVisibility(weeklyBlockId, View.VISIBLE)
      views.setTextViewText(weeklyPctId, "${wkPct}%")
      views.setTextColor(weeklyPctId, resolveAccentColor(wkPct))
      views.setTextViewText(weeklyResetId, "리셋 $wkReset")
      applyProgressBar(views, weeklyOkId, weeklyWarnId, weeklyCritId, wkPct)
    } else {
      views.setViewVisibility(weeklyBlockId, View.GONE)
    }
  }

  private fun ensureChannel(nm: NotificationManager) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val existing = nm.getNotificationChannel(CHANNEL_ID)
      if (existing == null) {
        val channel = NotificationChannel(
          CHANNEL_ID,
          "Coding Agent 상단 사용량 바",
          NotificationManager.IMPORTANCE_DEFAULT
        ).apply {
          description = "5시간 및 주간 Coding Agent 남은 잔량을 상단 알림창에 고정 표시합니다."
          setSound(null, null)
          enableVibration(false)
          lockscreenVisibility = android.app.Notification.VISIBILITY_PUBLIC
        }
        nm.createNotificationChannel(channel)
      }
    }
  }

  private fun resolveAccentColor(percent: Int): Int = when {
    percent <= 10 -> Color.parseColor("#EF4444")
    percent <= 20 -> Color.parseColor("#F59E0B")
    else -> Color.parseColor("#22C55E")
  }

  private fun applyProgressBar(
    views: RemoteViews,
    okId: Int,
    warnId: Int,
    critId: Int,
    percent: Int
  ) {
    val activeId = when {
      percent <= 10 -> critId
      percent <= 20 -> warnId
      else -> okId
    }
    views.setViewVisibility(okId, if (activeId == okId) View.VISIBLE else View.GONE)
    views.setViewVisibility(warnId, if (activeId == warnId) View.VISIBLE else View.GONE)
    views.setViewVisibility(critId, if (activeId == critId) View.VISIBLE else View.GONE)
    views.setProgressBar(activeId, 100, percent.coerceIn(0, 100), false)
  }

  companion object {
    const val CHANNEL_ID = "antigravity-usage-ongoing-v2"
    const val NOTIFICATION_ID = 47821

    private var activeContextRef: WeakReference<ReactApplicationContext>? = null

    fun emitAction(actionName: String): Boolean {
      val ctx = activeContextRef?.get() ?: return false
      if (!ctx.hasActiveReactInstance()) {
        return false
      }
      val params = Arguments.createMap().apply {
        putString("action", actionName)
      }
      ctx
        .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
        .emit("UsageNotificationAction", params)
      return true
    }
  }
}

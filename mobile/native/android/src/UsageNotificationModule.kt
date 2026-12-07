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
      val context = reactApplicationContext
      val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      ensureChannel(nm)

      val fiveHourPct = fiveHourRemain.coerceIn(0, 100)
      val weeklyPct = weeklyRemain.coerceIn(0, 100)
      val pkgName = context.packageName

      val collapsed = RemoteViews(pkgName, R.layout.notification_usage_collapsed)
      collapsed.setTextViewText(R.id.collapsed_5h_pct, "${fiveHourPct}%")
      collapsed.setTextColor(R.id.collapsed_5h_pct, resolveAccentColor(fiveHourPct))
      applyProgressBar(
        collapsed,
        R.id.collapsed_bar_5h_ok,
        R.id.collapsed_bar_5h_warn,
        R.id.collapsed_bar_5h_crit,
        fiveHourPct
      )

      collapsed.setTextViewText(R.id.collapsed_weekly_pct, "${weeklyPct}%")
      collapsed.setTextColor(R.id.collapsed_weekly_pct, resolveAccentColor(weeklyPct))
      applyProgressBar(
        collapsed,
        R.id.collapsed_bar_weekly_ok,
        R.id.collapsed_bar_weekly_warn,
        R.id.collapsed_bar_weekly_crit,
        weeklyPct
      )

      val expanded = RemoteViews(pkgName, R.layout.notification_usage_expanded)
      expanded.setTextViewText(R.id.expanded_5h_pct, "${fiveHourPct}%")
      expanded.setTextColor(R.id.expanded_5h_pct, resolveAccentColor(fiveHourPct))
      expanded.setTextViewText(R.id.expanded_5h_reset, "리셋 $fiveHourReset")
      applyProgressBar(
        expanded,
        R.id.expanded_bar_5h_ok,
        R.id.expanded_bar_5h_warn,
        R.id.expanded_bar_5h_crit,
        fiveHourPct
      )

      expanded.setTextViewText(R.id.expanded_weekly_pct, "${weeklyPct}%")
      expanded.setTextColor(R.id.expanded_weekly_pct, resolveAccentColor(weeklyPct))
      expanded.setTextViewText(R.id.expanded_weekly_reset, "리셋 $weeklyReset")
      applyProgressBar(
        expanded,
        R.id.expanded_bar_weekly_ok,
        R.id.expanded_bar_weekly_warn,
        R.id.expanded_bar_weekly_crit,
        weeklyPct
      )
      expanded.setTextViewText(R.id.expanded_footer, "$activeModel · $sourceLabel")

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

      val builder = NotificationCompat.Builder(context, CHANNEL_ID)
        .setSmallIcon(R.drawable.ic_stat_antigravity)
        .setContentTitle("5시간 남음 ${fiveHourPct}% · 주간 남음 ${weeklyPct}%")
        .setContentText("$activeModel · 5h 리셋 $fiveHourReset")
        .setStyle(NotificationCompat.DecoratedCustomViewStyle())
        .setCustomContentView(collapsed)
        .setCustomBigContentView(expanded)
        .setOngoing(true)
        .setOnlyAlertOnce(true)
        .setAutoCancel(false)
        .setShowWhen(true)
        .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
        .setColor(resolveAccentColor(minOf(fiveHourPct, weeklyPct)))
        .setPriority(NotificationCompat.PRIORITY_DEFAULT)
        .setContentIntent(contentIntent)
        .addAction(0, "새로고침", refreshPending)
        .addAction(0, "끄기", stopPending)

      nm.notify(NOTIFICATION_ID, builder.build())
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

  private fun ensureChannel(nm: NotificationManager) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val existing = nm.getNotificationChannel(CHANNEL_ID)
      if (existing == null) {
        val channel = NotificationChannel(
          CHANNEL_ID,
          "Antigravity 상단 사용량 바",
          NotificationManager.IMPORTANCE_DEFAULT
        ).apply {
          description = "5시간 및 주간 Antigravity 남은 잔량을 상단 알림창에 고정 표시합니다."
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

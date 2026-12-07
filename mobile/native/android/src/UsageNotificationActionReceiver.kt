package com.example.antigravitymonitor

import android.app.NotificationManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class UsageNotificationActionReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent?) {
    val action = intent?.action ?: return
    val refreshAction = "${context.packageName}.ACTION_USAGE_REFRESH"
    val stopAction = "${context.packageName}.ACTION_USAGE_STOP"

    when (action) {
      stopAction -> {
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
        nm?.cancel(UsageNotificationModule.NOTIFICATION_ID)
        UsageNotificationModule.emitAction("stop")
      }
      refreshAction -> {
        val emitted = UsageNotificationModule.emitAction("refresh")
        if (!emitted) {
          val launchIntent = context.packageManager.getLaunchIntentForPackage(context.packageName)
          if (launchIntent != null) {
            launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            context.startActivity(launchIntent)
          }
        }
      }
    }
  }
}

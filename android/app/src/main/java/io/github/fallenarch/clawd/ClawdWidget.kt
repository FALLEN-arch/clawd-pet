package io.github.fallenarch.clawd

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.util.Log
import android.widget.RemoteViews

/**
 * The home-screen Clawd card. The game is the only writer: it calls
 * ClawdAndroid.updateWidget whenever his mood changes, which stores the state in
 * SharedPreferences and asks this provider to redraw. onUpdate also reads the same
 * prefs, so the widget survives reboots and launcher restarts with his last mood.
 */
class ClawdWidget : AppWidgetProvider() {

    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        render(context.applicationContext, appWidgetManager, appWidgetIds)
    }

    companion object {
        private const val TAG = "ClawdWidget"
        private const val PREFS = "clawd_widget"
        private const val KEY_MOOD = "mood"
        private const val KEY_HAPPY = "happy"
        private const val KEY_LEVEL = "level"
        private const val KEY_DAYS = "days"

        private fun render(context: Context, manager: AppWidgetManager, ids: IntArray) {
            if (ids.isEmpty()) return
            val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            val mood = prefs.getString(KEY_MOOD, null) ?: context.getString(R.string.widget_waiting)
            val happy = prefs.getInt(KEY_HAPPY, 50).coerceIn(0, 100)
            val level = prefs.getInt(KEY_LEVEL, 1).coerceAtLeast(1)
            val days = prefs.getInt(KEY_DAYS, 1).coerceAtLeast(1)

            val launch = Intent(context, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }
            val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            val tap = PendingIntent.getActivity(context, 0, launch, flags)
            val stats = "♥ $happy%  ·  day $days"

            for (id in ids) {
                try {
                    val views = RemoteViews(context.packageName, R.layout.widget_clawd)
                    views.setTextViewText(R.id.widget_mood, mood)
                    views.setTextViewText(R.id.widget_level, "lvl $level")
                    views.setTextViewText(R.id.widget_stats, stats)
                    views.setProgressBar(R.id.widget_happy, 100, happy, false)
                    views.setOnClickPendingIntent(R.id.widget_root, tap)
                    views.setContentDescription(
                        R.id.widget_root,
                        "Clawd. $mood. Level $level, day $days, happiness $happy percent. Tap to open."
                    )
                    manager.updateAppWidget(id, views)
                } catch (error: Exception) {
                    // A launcher rejecting an update must never take the app down.
                    Log.w(TAG, "widget update failed", error)
                }
            }
        }

        /** Called from the JS bridge, on a background thread. */
        fun storeAndUpdate(context: Context, mood: String, happy: Int, level: Int, days: Int) {
            context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
                .putString(KEY_MOOD, mood)
                .putInt(KEY_HAPPY, happy.coerceIn(0, 100))
                .putInt(KEY_LEVEL, level.coerceAtLeast(1))
                .putInt(KEY_DAYS, days.coerceAtLeast(1))
                .apply()
            val manager = AppWidgetManager.getInstance(context)
            render(context, manager, manager.getAppWidgetIds(ComponentName(context, ClawdWidget::class.java)))
        }
    }
}

package app.dayline.tasks;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;

import java.util.TimeZone;

/**
 * Puts up the new day's vision board (new quote): once just after midnight, plus every
 * 3 hours as a safety net. Keeps going after a restart. Off when the automatic wallpaper is off.
 */
public class VisionJob extends JobService {
    static final int JOB_EVERY = 8401, JOB_MIDNIGHT = 8402;
    static final long EVERY = 3L * 60 * 60 * 1000;

    static void schedule(Context c) {
        JobScheduler js = c.getSystemService(JobScheduler.class);
        ComponentName me = new ComponentName(c, VisionJob.class);
        JobInfo pending = js.getPendingJob(JOB_EVERY);
        if (pending == null || pending.getIntervalMillis() != EVERY)
            js.schedule(new JobInfo.Builder(JOB_EVERY, me).setPeriodic(EVERY).setPersisted(true).build());
        long now = System.currentTimeMillis(), local = now + TimeZone.getDefault().getOffset(now);
        long untilMidnight = 86_400_000L - (local % 86_400_000L) + 60_000L; // a minute after midnight
        js.schedule(new JobInfo.Builder(JOB_MIDNIGHT, me).setMinimumLatency(untilMidnight).setOverrideDeadline(untilMidnight + 15 * 60_000L).setPersisted(true).build());
    }

    static void cancel(Context c) {
        JobScheduler js = c.getSystemService(JobScheduler.class);
        js.cancel(JOB_EVERY);
        js.cancel(JOB_MIDNIGHT);
    }

    @Override
    public boolean onStartJob(JobParameters params) {
        new Thread(() -> {
            VisionWallpaper.apply(getApplicationContext(), false);
            if (params.getJobId() == JOB_MIDNIGHT) schedule(getApplicationContext()); // and the next midnight
            jobFinished(params, false);
        }).start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        return true;
    }
}

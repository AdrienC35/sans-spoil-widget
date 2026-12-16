package org.ac2web.foot;
import android.app.job.*;
import android.content.*;

/** Lit ESPN, redessine, puis se reprogramme : chaque minute et demie pendant un match, sinon au prochain coup d'envoi (6 h au plus). */
public class Tache extends JobService {
  static void lancer(Context c, long dans) {
    JobInfo.Builder b = new JobInfo.Builder(dans == 0 ? 2 : 1, new ComponentName(c, Tache.class)).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setMinimumLatency(dans).setOverrideDeadline(dans + 60000);
    if (dans > 0) b.setPersisted(true);
    c.getSystemService(JobScheduler.class).schedule(b.build());
  }
  @Override public boolean onStartJob(JobParameters p) {
    new Thread(() -> {
      long dans = 15 * 60000;
      try { dans = Matchs.actualiser(this); } catch (Exception e) { android.util.Log.w("foot", e); }
      Widget.dessiner(this); jobFinished(p, false); lancer(this, dans);
    }).start();
    return true;
  }
  @Override public boolean onStopJob(JobParameters p) { return true; }
}

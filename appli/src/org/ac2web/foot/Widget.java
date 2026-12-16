package org.ac2web.foot;
import android.app.PendingIntent;
import android.appwidget.*;
import android.content.*;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.*;
import org.json.JSONObject;

public class Widget extends AppWidgetProvider {
  static final String SITE = "https://match.ac2-web.org/";
  static Intent ouvrir(String chemin) { return new Intent(Intent.ACTION_VIEW, Uri.parse(SITE + chemin)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); }

  @Override public void onUpdate(Context c, AppWidgetManager w, int[] ids) { dessiner(c); Tache.lancer(c, 0); }
  @Override public void onAppWidgetOptionsChanged(Context c, AppWidgetManager w, int id, Bundle b) { dessiner(c); }
  @Override public void onReceive(Context c, Intent i) {
    if ("oeil".equals(i.getAction())) { SharedPreferences p = c.getSharedPreferences("foot", 0); p.edit().putBoolean("cache", !p.getBoolean("cache", false)).commit(); dessiner(c); }
    else if ("maj".equals(i.getAction())) { c.getSharedPreferences("foot", 0).edit().remove("complet").apply(); Tache.lancer(c, 0); }
    else super.onReceive(c, i);
  }
  static PendingIntent geste(Context c, String a) { return PendingIntent.getBroadcast(c, 0, new Intent(c, Widget.class).setAction(a), PendingIntent.FLAG_IMMUTABLE); }
  static PendingIntent lien(Context c, int n, String chemin) { return PendingIntent.getActivity(c, n, ouvrir(chemin), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT); }
  static String date(String f, long t) { return new SimpleDateFormat(f, Locale.FRANCE).format(new Date(t)); }
  static String quand(long t) {
    String j = date("yyyyMMdd", t); long n = System.currentTimeMillis(), d = 24 * Matchs.H;
    if (j.equals(date("yyyyMMdd", n))) return "Aujourd'hui"; if (j.equals(date("yyyyMMdd", n + d))) return "Demain"; if (j.equals(date("yyyyMMdd", n - d))) return "Hier";
    String s = date(Math.abs(t - n) < 6 * d ? "EEEE" : "d MMM", t); return Character.toUpperCase(s.charAt(0)) + s.substring(1);
  }

  static void dessiner(Context c) {
    boolean cache = c.getSharedPreferences("foot", 0).getBoolean("cache", false); List<JSONObject> l = Matchs.choisir(c);
    AppWidgetManager w = AppWidgetManager.getInstance(c);
    int[] m = {R.id.m0, R.id.m1, R.id.m2}, h = {R.id.h0, R.id.h1, R.id.h2}, a = {R.id.a0, R.id.a1, R.id.a2}, s = {R.id.s0, R.id.s1, R.id.s2}, q = {R.id.q0, R.id.q1, R.id.q2};
    for (int id : w.getAppWidgetIds(new ComponentName(c, Widget.class))) {
      int haut = w.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 200), place = haut == 0 ? 3 : Math.max(1, Math.min(3, (haut - 52) / 37));
      RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
      v.setViewVisibility(R.id.vide, l.isEmpty() ? View.VISIBLE : View.GONE);
      v.setImageViewResource(R.id.oeil, cache ? R.drawable.oeil_barre : R.drawable.oeil); v.setInt(R.id.oeil, "setBackgroundResource", cache ? R.drawable.rond_jaune : R.drawable.rond); v.setContentDescription(R.id.oeil, cache ? "Sans spoil, activé" : "Sans spoil, désactivé");
      v.setOnClickPendingIntent(R.id.oeil, geste(c, "oeil")); v.setOnClickPendingIntent(R.id.maj, geste(c, "maj")); v.setOnClickPendingIntent(R.id.titre, lien(c, 9, ""));
      for (int i = 0; i < 3; i++) {
        boolean la = i < l.size() && i < place; v.setViewVisibility(m[i], la ? View.VISIBLE : View.GONE); if (!la) continue;
        JSONObject x = l.get(i), dom = x.optJSONObject("h"), ext = x.optJSONObject("a"); String st = x.optString("st"), dit = x.optString("q"); boolean avant = st.equals("pre"), ferme = cache && !avant, direct = st.equals("in");
        v.setImageViewBitmap(h[i], Matchs.disque(c, dom)); v.setImageViewBitmap(a[i], Matchs.disque(c, ext));
        v.setTextViewText(s[i], avant ? date("HH:mm", x.optLong("t")) : ferme ? "? – ?" : dom.optString("s") + " – " + ext.optString("s"));
        v.setTextViewText(q[i], !dit.isEmpty() && !(ferme && !direct) ? dit : quand(x.optLong("t"))); v.setTextColor(q[i], direct ? 0xFFFFE45C : 0xFFC3DCD0);
        v.setContentDescription(m[i], dom.optString("n") + " – " + ext.optString("n")); v.setOnClickPendingIntent(m[i], lien(c, i, "match/" + x.optString("lg") + "/" + x.optString("id") + (ferme ? "/cache" : "")));
      }
      w.updateAppWidget(id, v);
    }
  }
}

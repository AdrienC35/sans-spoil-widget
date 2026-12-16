package org.ac2web.foot;
import android.content.Context;
import android.graphics.*;
import java.io.*;
import java.net.*;
import java.nio.file.*;
import java.text.SimpleDateFormat;
import java.util.*;
import org.json.*;

/** Les matchs, lus chez ESPN depuis le téléphone et gardés dans un fichier. */
class Matchs {
  static final String[] LIGUES = {"fra.1", "uefa.champions", "fra.2"};
  static final String API = "https://site.api.espn.com/apis/site/v2/sports/soccer/", LOGO = "https://a.espncdn.com/combiner/i?w=144&h=144&img=/i/teamlogos/soccer/500/";
  static final long MIN = 60000, H = 60 * MIN;

  static byte[] lire(String u) throws IOException {
    HttpURLConnection c = (HttpURLConnection) new URL(u).openConnection(); c.setConnectTimeout(10000); c.setReadTimeout(15000);
    try { if (c.getResponseCode() != 200) throw new IOException(c.getResponseCode() + " " + u); try (InputStream i = c.getInputStream()) { ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] b = new byte[16384]; for (int n; (n = i.read(b)) > 0; ) o.write(b, 0, n); return o.toByteArray(); } } finally { c.disconnect(); }
  }
  static String jour(String f, long t) { SimpleDateFormat s = new SimpleDateFormat(f, Locale.US); s.setTimeZone(TimeZone.getTimeZone("America/New_York")); return s.format(new Date(t)); }
  static File fichier(Context c) { return new File(c.getFilesDir(), "matchs.json"); }
  static List<JSONObject> garde(Context c) {
    List<JSONObject> l = new ArrayList<>();
    try { JSONArray a = new JSONArray(new String(Files.readAllBytes(fichier(c).toPath()), "UTF-8")); for (int i = 0; i < a.length(); i++) l.add(a.getJSONObject(i)); } catch (Exception e) { /* premier lancement */ }
    return l;
  }
  /** En cours, ou tout près de l'être. */
  static boolean chaud(JSONObject m, long t) { long d = m.optLong("t"); return m.optString("st").equals("in") || m.optString("st").equals("pre") && d < t + 10 * MIN && d > t - 4 * H; }

  static long actualiser(Context c) throws Exception {
    long t = System.currentTimeMillis(); Map<String, JSONObject> tous = new LinkedHashMap<>(); for (JSONObject m : garde(c)) tous.put(m.getString("id"), m);
    Set<String> vite = new LinkedHashSet<>(); for (JSONObject m : tous.values()) if (chaud(m, t)) vite.add(m.getString("lg") + "/scoreboard?dates=" + jour("yyyyMMdd", m.getLong("t")));
    boolean complet = vite.isEmpty() || t - c.getSharedPreferences("foot", 0).getLong("complet", 0) > 3 * H; int bons = 0;
    if (complet) for (String lg : LIGUES) for (long m : new long[] {t - 4 * 24 * H, t + 24 * 24 * H}) vite.add(lg + "/scoreboard?dates=" + jour("yyyyMM", m));
    for (String u : vite) try { JSONArray e = new JSONObject(new String(lire(API + u), "UTF-8")).getJSONArray("events"); bons++; for (int i = 0; i < e.length(); i++) { JSONObject m = match(u.substring(0, u.indexOf('/')), e.getJSONObject(i)); if (m != null) tous.put(m.getString("id"), m); } } catch (IOException x) { android.util.Log.w("foot", x.getMessage()); }
    if (bons == 0) throw new IOException("ESPN ne répond pas");
    tous.values().removeIf(m -> m.optLong("t") < t - 8 * 24 * H);
    File n = new File(c.getFilesDir(), "neuf.json"); Files.write(n.toPath(), new JSONArray(tous.values()).toString().getBytes("UTF-8")); n.renameTo(fichier(c));
    if (complet && bons == vite.size()) c.getSharedPreferences("foot", 0).edit().putLong("complet", t).apply();
    long dans = 6 * H; for (JSONObject m : tous.values()) { if (chaud(m, t)) return 90000; long d = m.optLong("t") - 10 * MIN - t; if (d > 0 && m.optString("st").equals("pre")) dans = Math.min(dans, d + MIN); }
    for (JSONObject m : choisir(c)) for (String k : new String[] {"h", "a"}) logo(c, m.getJSONObject(k).getString("id"), true);
    return Math.max(dans, MIN);
  }
  static JSONObject match(String lg, JSONObject e) throws JSONException {
    JSONObject r = new JSONObject(), s = e.getJSONObject("status"), ty = s.getJSONObject("type"); String nom = ty.optString("name"), st = ty.optString("state", "pre");
    JSONArray q = e.getJSONArray("competitions").getJSONObject(0).getJSONArray("competitors");
    for (int i = 0; i < q.length(); i++) { JSONObject x = q.getJSONObject(i), eq = x.getJSONObject("team"), o = new JSONObject(); o.put("id", eq.getString("id")); o.put("n", eq.optString("shortDisplayName")); o.put("ab", eq.optString("abbreviation")); o.put("s", x.optString("score", "0")); r.put(x.getString("homeAway").equals("home") ? "h" : "a", o); }
    if (!r.has("h") || !r.has("a")) return null;
    SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm'Z'", Locale.US); f.setTimeZone(TimeZone.getTimeZone("UTC"));
    try { r.put("t", f.parse(e.getString("date")).getTime()); } catch (java.text.ParseException x) { return null; }
    r.put("id", e.getString("id")); r.put("lg", lg); r.put("st", st);
    r.put("q", nom.contains("HALFTIME") ? "Pause" : nom.contains("POSTPONED") ? "Reporté" : nom.matches(".*(CANCELED|ABANDONED).*") ? "Annulé" : st.equals("in") ? s.optString("displayClock").split("\\+")[0] : "");
    return r;
  }
  static int rang(JSONObject m) { return Arrays.asList(LIGUES).indexOf(m.optString("lg")); }
  /** Trois matchs : le direct d'abord, puis le prochain et le dernier terminé, puis les suivants. */
  static List<JSONObject> choisir(Context c) {
    long t = System.currentTimeMillis(); List<JSONObject> direct = new ArrayList<>(), suite = new ArrayList<>(), fini = new ArrayList<>();
    for (JSONObject m : garde(c)) { String st = m.optString("st"); if (st.equals("in")) direct.add(m); else if (st.equals("post")) fini.add(m); else if (m.optLong("t") > t - H) suite.add(m); }
    direct.sort(Comparator.comparingInt(Matchs::rang));
    suite.sort(Comparator.comparingLong((JSONObject m) -> m.optLong("t")).thenComparingInt(Matchs::rang));
    fini.sort(Comparator.comparingLong((JSONObject m) -> -m.optLong("t")).thenComparingInt(Matchs::rang));
    LinkedHashSet<JSONObject> l = new LinkedHashSet<>(direct); if (!suite.isEmpty()) l.add(suite.get(0)); if (!fini.isEmpty()) l.add(fini.get(0)); l.addAll(suite); l.addAll(fini);
    List<JSONObject> r = new ArrayList<>(l).subList(0, Math.min(3, l.size()));
    r.sort(Comparator.comparing((JSONObject m) -> !m.optString("st").equals("in")).thenComparingLong(m -> m.optLong("t")));
    return r;
  }
  /** Le logo sur un disque blanc ; les initiales si l'image manque. */
  static Bitmap logo(Context c, String id, boolean reseau) {
    File f = new File(c.getFilesDir(), "logo" + id.replaceAll("\\D", "") + ".png");
    if (!f.exists() && reseau) try { Files.write(f.toPath(), lire(LOGO + id + ".png")); } catch (IOException e) { f.delete(); }
    return f.exists() ? BitmapFactory.decodeFile(f.getPath()) : null;
  }
  static Bitmap disque(Context c, JSONObject e) {
    int n = 132; Bitmap b = Bitmap.createBitmap(n, n, Bitmap.Config.ARGB_8888), l = logo(c, e.optString("id"), false); Canvas v = new Canvas(b); Paint p = new Paint(3); p.setColor(Color.WHITE); v.drawCircle(n / 2f, n / 2f, n / 2f, p);
    if (l != null) v.drawBitmap(l, null, new Rect(20, 20, n - 20, n - 20), p);
    else { String s = e.optString("ab"); p.setColor(0xFF0B5D38); p.setTypeface(Typeface.DEFAULT_BOLD); p.setTextAlign(Paint.Align.CENTER); p.setTextSize(s.length() > 3 ? 36 : 44); v.drawText(s, n / 2f, n / 2f + 15, p); }
    return b;
  }
}

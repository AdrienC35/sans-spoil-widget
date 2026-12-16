package org.ac2web.foot;
import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.*;
import android.os.Bundle;
import android.view.Gravity;
import android.widget.*;

/** Deux boutons : poser le widget, ouvrir le site dans le navigateur habituel (la connexion y reste). */
public class Accueil extends Activity {
  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    AppWidgetManager w = AppWidgetManager.getInstance(this);
    ComponentName nom = new ComponentName(this, Widget.class);
    LinearLayout v = new LinearLayout(this); v.setOrientation(LinearLayout.VERTICAL); v.setGravity(Gravity.CENTER); v.setPadding(48, 48, 48, 48);
    bouton(v, "Ajouter le widget", () -> { if (w.isRequestPinAppWidgetSupported()) w.requestPinAppWidget(nom, null, null); else Toast.makeText(this, "Appui long sur l'écran d'accueil, puis Widgets, puis Foot", Toast.LENGTH_LONG).show(); });
    bouton(v, "Voir tous les matchs", () -> startActivity(Widget.ouvrir("")));
    setContentView(v);
    if (b == null && w.getAppWidgetIds(nom).length > 0) { Tache.lancer(this, 0); startActivity(Widget.ouvrir("")); finish(); }
  }
  void bouton(LinearLayout v, String texte, Runnable r) { Button b = new Button(this); b.setText(texte); b.setTextSize(18); b.setOnClickListener(x -> r.run()); v.addView(b, new LinearLayout.LayoutParams(-1, -2)); }
}

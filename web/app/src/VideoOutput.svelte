<script>
  import Toggle from './widgets/Toggle.svelte';
  import { endpoint } from './lib/whip.js';

  let { config } = $props();
  const labels = {
    en: ['Video output','Enable WebRTC output','Bearer token (optional)','Reconnect automatically','Codec · Auto','Off','Waiting for signal','Connecting','Connected','Retrying','Disconnected','Failed. Check URL and token.'],
    pl: ['Wyjście wideo','Włącz wyjście WebRTC','Token dostępu (opcjonalny)','Wznawiaj automatycznie','Kodek · Automatyczny','Wyłączone','Oczekiwanie na sygnał','Łączenie','Połączono','Ponawianie','Rozłączono','Błąd. Sprawdź adres i token.'],
    de: ['Videoausgabe','WebRTC-Ausgabe aktivieren','Zugriffstoken (optional)','Automatisch neu verbinden','Codec · Automatisch','Aus','Warte auf Signal','Verbindungsaufbau','Verbunden','Erneuter Versuch','Getrennt','Fehler. URL und Token prüfen.'],
    es: ['Salida de vídeo','Activar salida WebRTC','Token de acceso (opcional)','Reconectar automáticamente','Códec · Automático','Desactivado','Esperando señal','Conectando','Conectado','Reintentando','Desconectado','Error. Comprueba la URL y el token.'],
    fr: ['Sortie vidéo','Activer la sortie WebRTC','Jeton d’accès (facultatif)','Reconnexion automatique','Codec · Automatique','Désactivée','En attente du signal','Connexion','Connectée','Nouvelle tentative','Déconnectée','Échec. Vérifiez l’URL et le jeton.'],
    it: ['Uscita video','Attiva uscita WebRTC','Token di accesso (facoltativo)','Riconnetti automaticamente','Codec · Automatico','Disattivata','In attesa del segnale','Connessione','Connessa','Nuovo tentativo','Disconnessa','Errore. Controlla URL e token.'],
    cs: ['Výstup videa','Zapnout výstup WebRTC','Přístupový token (volitelný)','Automaticky obnovit připojení','Kodek · Automaticky','Vypnuto','Čekání na signál','Připojování','Připojeno','Opakování pokusu','Odpojeno','Chyba. Zkontrolujte URL a token.'],
    zh: ['视频输出','启用 WebRTC 输出','访问令牌（可选）','自动重连','编解码器 · 自动','关闭','等待信号','连接中','已连接','正在重试','已断开','连接失败。请检查网址和令牌。'],
  };
  const t = labels[navigator.language.split('-')[0]] ?? labels.en;
  const states = ['off', 'waiting', 'connecting', 'connected', 'retrying', 'disconnected', 'failed'];
  const valid = $derived.by(() => {
    try { return !!endpoint(config.url); } catch { return false; }
  });
</script>

<section>
  <h2>{t[0]}</h2>
  <label>WHIP URL
    <input type="url" bind:value={config.url} disabled={config.enabled} aria-invalid={!valid} spellcheck="false" />
  </label>
  <label>{t[2]}
    <input type="password" bind:value={config.token} disabled={config.enabled} autocomplete="off" maxlength="1024" />
  </label>
  <div>{t[3]} <Toggle label={t[3]} checked={config.reconnect} disabled={config.enabled} onchange={v => config.reconnect = v} /></div>
  <div>{t[1]} <Toggle label={t[1]} checked={config.enabled} disabled={!valid} onchange={v => config.enabled = v} /></div>
  <div>{t[4]} <span role="status" class:live={config.status === 'connected'}>{t[5 + states.indexOf(config.status)]}</span></div>
</section>

<style>
  section { border-top: 1px solid var(--line); margin-top: 18px; padding: 14px 0 24px; }
  h2 { font-size: 19px; margin: 0 0 14px; }
  label { display: grid; gap: 5px; margin-bottom: 12px; color: var(--text2); }
  input { font: 14px var(--mono); background: var(--raised); border: 1px solid var(--button-line);
    color: var(--text); padding: 10px; min-width: 0; border-radius: 6px; }
  input[aria-invalid=true] { border-color: var(--critical); }
  div { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  span { text-align: right; color: var(--text2); }
  .live { color: var(--accent); }
</style>

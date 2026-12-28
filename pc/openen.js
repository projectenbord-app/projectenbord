// Wordt door Windows gestart bij een link als projectenbord:open/repo%3Anaam.
// Opent alleen bestanden uit bestanden.txt, dus een andere website kan hier niets anders mee starten.
var fso = new ActiveXObject('Scripting.FileSystemObject');
var map = fso.GetParentFolderName(WScript.ScriptFullName);
function zeg(t) { WScript.CreateObject('WScript.Shell').Popup(t, 0, 'Projectenbord', 48); }
(function () {
  if (WScript.Arguments.length !== 1) return;
  var m = /^projectenbord:(?:\/\/)?open\/([\w.%:-]{1,200})\/?$/i.exec(WScript.Arguments(0)), id;
  if (!m) return;
  try { id = decodeURIComponent(m[1]); } catch (e) { return; }
  var pad = null, f = fso.OpenTextFile(map + '\\bestanden.txt', 1, false, -1);
  while (!f.AtEndOfStream) {
    var r = f.ReadLine(), i = r.indexOf('=');
    if (i > 0 && r.substring(0, i) === id) pad = r.substring(i + 1);
  }
  f.Close();
  if (!pad) return zeg('Voor dit project is op deze pc geen bestand gekoppeld.');
  if (!fso.FileExists(pad)) return zeg('Dit bestand staat er niet meer:\n\n' + pad + '\n\nIs het verplaatst? Koppel het dan opnieuw.');
  new ActiveXObject('Shell.Application').ShellExecute(pad, '', fso.GetParentFolderName(pad), 'open', 1);
})();

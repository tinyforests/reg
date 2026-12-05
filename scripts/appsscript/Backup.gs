/* ============================================================
   Nightly backup of the backend spreadsheet.

   The spreadsheet behind this script holds everything that is not in the
   public repo: submissions, steward sessions, claims, steward notes and
   species, sign orders, private coordinates and addresses. Until now it
   had no backup beyond Google's own version history.

   backupSpreadsheet() copies the whole spreadsheet into the private Drive
   folder BACKUP_FOLDER as "Registry backend YYYY-MM-DD HHmm" and keeps the
   newest BACKUP_KEEP copies. Copies are never shared.

   One-time setup, from the Apps Script editor: run installBackupTrigger()
   once and grant the Drive permission. It is safe to run again.
   ============================================================ */

var BACKUP_FOLDER = 'Ecological Registry -- backend backups';
var BACKUP_KEEP   = 30;

function backupSpreadsheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var folders = DriveApp.getFoldersByName(BACKUP_FOLDER);
  var folder  = folders.hasNext() ? folders.next() : DriveApp.createFolder(BACKUP_FOLDER);

  var stamp = Utilities.formatDate(new Date(), 'Australia/Melbourne', 'yyyy-MM-dd HHmm');
  DriveApp.getFileById(ss.getId()).makeCopy('Registry backend ' + stamp, folder);

  var files = [], it = folder.getFiles();
  while (it.hasNext()) files.push(it.next());
  files.sort(function (a, b) { return b.getDateCreated() - a.getDateCreated(); });
  for (var i = BACKUP_KEEP; i < files.length; i++) files[i].setTrashed(true);
}

function installBackupTrigger() {
  var exists = ScriptApp.getProjectTriggers().some(function (t) {
    return t.getHandlerFunction() === 'backupSpreadsheet';
  });
  if (!exists) {
    ScriptApp.newTrigger('backupSpreadsheet').timeBased().everyDays(1).atHour(3)
      .inTimezone('Australia/Melbourne').create();
  }
  backupSpreadsheet();  // take the first copy now, and prove the permission works
}

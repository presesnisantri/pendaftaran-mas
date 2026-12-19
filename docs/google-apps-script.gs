/**
 * Google Apps Script Web App untuk Penyimpanan Media Pendaftaran MAS
 *
 * ATURAN KEAMANAN KETAT:
 * JANGAN menaruh UPLOAD_SECRET secara langsung (hardcode) di file ini!
 * Simpan rahasia di: Project Settings > Script Properties:
 *   - UPLOAD_SECRET : secret acak minimal 32 karakter (harus sama dengan GDRIVE_SECRET di Cloudflare Worker)
 *   - ROOT_FOLDER_ID: (opsional) ID folder Google Drive tujuan. Jika kosong, otomatis membuat folder "MAS Pendaftaran".
 *
 * Deploy sebagai Web App:
 *   - Execute as: Me
 *   - Who has access: Anyone
 */

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse({ ok: false, error: 'Payload kosong' });
    }

    var props = PropertiesService.getScriptProperties();
    var expectedSecret = props.getProperty('UPLOAD_SECRET');
    if (!expectedSecret || expectedSecret.length < 16) {
      return jsonResponse({ ok: false, error: 'UPLOAD_SECRET belum dikonfigurasi di Script Properties' });
    }

    var payload = JSON.parse(e.postData.contents);
    if (!payload || payload.secret !== expectedSecret) {
      return jsonResponse({ ok: false, error: 'Unauthorized' });
    }

    if (payload.action === 'upload') {
      return handleUpload(payload, props);
    }

    if (payload.action === 'delete') {
      return handleDelete(payload, props);
    }

    if (payload.action === 'download') {
      return handleDownload(payload);
    }

    return jsonResponse({ ok: false, error: 'Action tidak dikenal' });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function handleUpload(payload, props) {
  var daerahName = payload.daerahFolder ? sanitizeName(payload.daerahFolder) : '';
  var branchName = sanitizeName(payload.branchFolder || 'Umum');
  var regFolderName = sanitizeName(payload.regFolder || 'Peserta');
  var fileName = sanitizeName(payload.fileName || 'dokumen');

  var bytes = Utilities.base64Decode(payload.base64);
  var blob = Utilities.newBlob(bytes, payload.mimeType || 'application/octet-stream', fileName);

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  var file;
  try {
    var rootFolder = getOrCreateRootFolder(props);
    var parentFolder = daerahName ? getOrCreateSubFolder(rootFolder, daerahName) : rootFolder;
    var branchFolder = getOrCreateSubFolder(parentFolder, branchName);
    var regFolder = getOrCreateSubFolder(branchFolder, regFolderName);
    file = regFolder.createFile(blob);
  } finally {
    lock.releaseLock();
  }

  // Biarkan file privat — akses hanya melalui proxy terautentikasi /api/admin/files/:fileId
  var fileId = file.getId();
  return jsonResponse({
    ok: true,
    fileId: fileId,
    driveUrl: 'https://drive.google.com/file/d/' + fileId + '/view',
    previewUrl: 'https://drive.google.com/file/d/' + fileId + '/preview',
    imageUrl: 'https://lh3.googleusercontent.com/d/' + fileId
  });
}

function handleDelete(payload, props) {
  if (!payload.fileId) {
    return jsonResponse({ ok: false, error: 'fileId wajib diisi' });
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var rootFolderId = getOrCreateRootFolder(props).getId();
    var file = DriveApp.getFileById(String(payload.fileId));
    var parents = collectFolders(file.getParents());

    if (!file.isTrashed()) {
      file.setTrashed(true);
    }

    cleanupEmptyFolders(parents, rootFolderId);
    return jsonResponse({ ok: true });
  } finally {
    lock.releaseLock();
  }
}

function handleDownload(payload) {
  if (!payload.fileId) {
    return jsonResponse({ ok: false, error: 'fileId wajib diisi' });
  }

  var file = DriveApp.getFileById(String(payload.fileId));
  if (file.isTrashed()) {
    return jsonResponse({ ok: false, error: 'File tidak ditemukan atau sudah dihapus' });
  }

  var blob = file.getBlob();
  return jsonResponse({
    ok: true,
    fileName: file.getName() || 'dokumen',
    mimeType: blob.getContentType() || 'application/octet-stream',
    base64: Utilities.base64Encode(blob.getBytes())
  });
}

function collectFolders(iterator) {
  var list = [];
  while (iterator.hasNext()) {
    list.push(iterator.next());
  }
  return list;
}

function isFolderEmpty(folder) {
  var files = folder.getFiles();
  while (files.hasNext()) {
    if (!files.next().isTrashed()) {
      return false;
    }
  }
  var subFolders = folder.getFolders();
  while (subFolders.hasNext()) {
    if (!subFolders.next().isTrashed()) {
      return false;
    }
  }
  return true;
}

function cleanupEmptyFolders(folders, rootFolderId) {
  var queue = folders.slice();
  var visited = {};
  visited[rootFolderId] = true;

  while (queue.length > 0) {
    var folder = queue.shift();
    var folderId = folder.getId();
    if (visited[folderId] || folder.isTrashed()) {
      continue;
    }
    visited[folderId] = true;

    if (!isFolderEmpty(folder)) {
      continue;
    }

    var parents = collectFolders(folder.getParents());
    folder.setTrashed(true);
    for (var i = 0; i < parents.length; i++) {
      queue.push(parents[i]);
    }
  }
}

function getOrCreateRootFolder(props) {
  var rootId = props.getProperty('ROOT_FOLDER_ID');
  if (rootId) {
    return DriveApp.getFolderById(rootId);
  }
  return getOrCreateSubFolder(DriveApp.getRootFolder(), 'MAS Pendaftaran');
}

function getOrCreateSubFolder(parent, name) {
  var folders = parent.getFoldersByName(name);
  while (folders.hasNext()) {
    var folder = folders.next();
    if (!folder.isTrashed()) {
      return folder;
    }
  }
  return parent.createFolder(name);
}

function sanitizeName(input) {
  return String(input || 'item')
    .replace(/[\\/:*?"<>|]/g, '-')
    .trim()
    .slice(0, 100);
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

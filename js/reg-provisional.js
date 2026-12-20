// Keep registration links usable without requesting private submission data.
function loadProvisionalProfile() {
  ['record', 'published', 'retry'].forEach(function(id) {
    document.getElementById(id).hidden = true;
  });
  document.getElementById('message').textContent =
    'Provisional profiles are temporarily unavailable. Your registration email contains your provisional score. There is no need to register again.';
}

if (typeof document !== 'undefined') loadProvisionalProfile();

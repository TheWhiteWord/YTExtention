// jsdom does not implement the native <dialog> modal methods; the app uses
// <dialog>/showModal for the video edit dialog, so provide minimal stubs.
if (!HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function close() {
    this.open = false;
  };
}

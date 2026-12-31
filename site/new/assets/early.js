/* Runs before the page is drawn: says that scripts work, so header photos can wait until they are loaded.
   If the main script never arrives, everything shows after four seconds anyway. */
document.documentElement.classList.add('js');
setTimeout(function () { document.documentElement.classList.add('late'); }, 4000);

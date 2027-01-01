let toastTimer1, toastTimer2, toastTimer3;
export function showMobileToasts() {
  if (window.innerWidth > 500) return;
  const t = document.getElementById("toast-1"),
    e = document.getElementById("toast-2"),
    s = document.getElementById("toast-3");
  t &&
    e &&
    s &&
    (sessionStorage.getItem("contactToastShown") ||
      (clearTimeout(toastTimer1),
        clearTimeout(toastTimer2),
        clearTimeout(toastTimer3),
        (toastTimer1 = setTimeout(() => {
          (t.classList.add("show"),
            setTimeout(() => t.classList.remove("show"), 3e3));
        }, 800)),
        (toastTimer2 = setTimeout(() => {
          (e.classList.add("show"),
            setTimeout(() => e.classList.remove("show"), 3e3));
        }, 4300)),
        (toastTimer3 = setTimeout(() => {
          (s.classList.add("show"),
            setTimeout(() => s.classList.remove("show"), 3e3));
        }, 7800)),
        sessionStorage.setItem("contactToastShown", "true")));
}

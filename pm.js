const uuid = (n) => "ce06" + n + "-43e5-11e4-916c-0800200c9a66";
export function decode(n, v) {
  const u = (i) => v.getUint16(i, true);
  if (n === "0031")
    return {
      distance: ((u(3) + 65536 * v.getUint8(5)) / 10).toFixed(1) + " m",
    };
  if (n === "0032") {
    const pace = Math.round(u(7) / 100);
    return {
      rate: v.getUint8(5) + " spm",
      pace:
        Math.floor(pace / 60) +
        ":" +
        String(pace % 60).padStart(2, "0") +
        " /500 m",
    };
  }
  if (n === "0036") return { power: u(3) + " W" };
}
let device;
export async function connect(show) {
  if (window.nativeApp) {
    const metrics = {};
    try {
      await window.nativeApp.connect(
        uuid("0030"),
        ["0031", "0032", "0036"].map(uuid),
        (c, v) => {
          Object.assign(metrics, decode(c.slice(4, 8), v));
          show(Object.values(metrics).join(" · "));
        },
        () => show("Disconnected. Connect again to retry."),
      );
    } catch {
      disconnect();
      show("Unable to pair. Continue manually or retry.");
    }
    return;
  }
  if (!navigator.bluetooth)
    return show(
      "Bluetooth unavailable. Continue manually or use compatible Chrome over HTTPS.",
    );
  try {
    device ??= await navigator.bluetooth.requestDevice({
      filters: [{ namePrefix: "PM5" }],
      optionalServices: [uuid("0030")],
    });
    device.ongattserverdisconnected = () =>
      show("Disconnected. Press Connect to retry.");
    const server = await device.gatt.connect();
    const service = await server.getPrimaryService(uuid("0030"));
    const metrics = {};
    show("Connected · Start rowing");
    for (const n of ["0031", "0032", "0036"]) {
      const c = await service.getCharacteristic(uuid(n));
      c.oncharacteristicvaluechanged = (e) => {
        Object.assign(metrics, decode(n, e.target.value));
        show(Object.values(metrics).join(" · "));
      };
      await c.startNotifications();
    }
  } catch {
    disconnect();
    show("Connection unavailable. Retry or continue manually.");
  }
}
export function disconnect() {
  window.nativeApp?.disconnect();
  if (device) {
    device.ongattserverdisconnected = null;
    device.gatt.disconnect();
    device = null;
  }
}

const uuid = (n) => "ce06" + n + "-43e5-11e4-916c-0800200c9a66";
export function decode(n, v, sport = "Row") {
  if (v.byteLength < ({ "0031": 6, "0032": 9, "0036": 5 }[n] || Infinity))
    return {};
  const bike = sport === "Bike";
  const u = (i) => v.getUint16(i, true);
  if (n === "0031")
    return {
      distance: ((u(3) + 65536 * v.getUint8(5)) / 10).toFixed(1) + " m",
    };
  if (n === "0032") {
    const pace = bike
      ? u(3)
        ? Math.round(1000000 / u(3))
        : 0
      : Math.round(u(7) / 100);
    return {
      rate: v.getUint8(5) + (bike ? " rpm" : " spm"),
      pace:
        Math.floor(pace / 60) +
        ":" +
        String(pace % 60).padStart(2, "0") +
        (bike ? " /1000 m" : " /500 m"),
    };
  }
  if (n === "0036") return { power: u(3) + " W" };
}
let device,
  generation = 0;
export async function connect(show, sport = "Row", onData = () => {}) {
  disconnect();
  const ticket = ++generation;
  const metrics = {};
  function update(n, v) {
    if (ticket !== generation) return;
    Object.assign(metrics, decode(n, v, sport));
    onData(metrics);
    show(Object.values(metrics).join(" · "));
  }
  show("Select the PM5 number shown on your monitor.");

  if (window.nativeApp) {
    try {
      await window.nativeApp.connect(
        uuid("0030"),
        ["0031", "0032", "0036"].map(uuid),
        (c, v) => {
          update(c.slice(4, 8), v);
        },
        () => {
          if (ticket === generation)
            show("Disconnected. Connect again to retry.");
        },
        () => ticket === generation,
      );
      if (ticket === generation && !Object.keys(metrics).length)
        show("Connected · Start moving");
    } catch {
      if (ticket !== generation) return;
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
    const picked = await navigator.bluetooth.requestDevice({
      filters: [{ namePrefix: "PM5" }],
      optionalServices: [uuid("0030")],
    });
    if (ticket !== generation) return;
    device = picked;
    device.ongattserverdisconnected = () =>
      show("Disconnected. Press Connect to retry.");
    const server = await device.gatt.connect();
    const service = await server.getPrimaryService(uuid("0030"));

    show("Connected · Start moving");
    for (const n of ["0031", "0032", "0036"]) {
      const c = await service.getCharacteristic(uuid(n));
      c.oncharacteristicvaluechanged = (e) => {
        update(n, e.target.value);
      };
      await c.startNotifications();
    }
  } catch {
    if (ticket !== generation) return;
    disconnect();
    show("Connection unavailable. Retry or continue manually.");
  }
}
export function disconnect() {
  generation++;
  window.nativeApp?.disconnect();
  if (device) {
    device.ongattserverdisconnected = null;
    device.gatt.disconnect();
    device = null;
  }
}

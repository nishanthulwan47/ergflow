import { CapacitorHttp } from "@capacitor/core";
import { Haptics } from "@capacitor/haptics";
import { Share } from "@capacitor/share";
import { Filesystem, Directory, Encoding } from "@capacitor/filesystem";
import { BleClient } from "@capacitor-community/bluetooth-le";
let peripheral;
window.nativeApp = {
  guestOnly: !ERGFLOW_ORIGIN,
  async api(action, headers, data) {
    if (!ERGFLOW_ORIGIN)
      throw Error("Guest build. Sync requires a configured HTTPS server.");
    const res = await CapacitorHttp.post({
      url: ERGFLOW_ORIGIN + "/api/" + action,
      headers,
      data,
    });
    return { ok: res.status === 200, status: res.status, json: () => res.data };
  },
  cue: () => Haptics.vibrate({ duration: 120 }),
  async export(csv) {
    const { uri } = await Filesystem.writeFile({
      path: "ergflow.csv",
      directory: Directory.Cache,
      data: csv,
      encoding: Encoding.UTF8,
    });
    await Share.share({ files: [uri] });
  },
  async connect(service, characteristics, update, ended) {
    await BleClient.initialize();
    const { deviceId } = await BleClient.requestDevice({ namePrefix: "PM5" });
    await BleClient.connect(deviceId, () => {
      peripheral = null;
      ended();
    });
    peripheral = deviceId;
    for (const c of characteristics)
      await BleClient.startNotifications(deviceId, service, c, (v) =>
        update(c, v),
      );
  },
  disconnect() {
    if (peripheral) BleClient.disconnect(peripheral);
    peripheral = null;
  },
};
import("./app.js");

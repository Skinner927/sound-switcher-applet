import Clutter from "gi.Clutter";
import St from "gi.St";
import applet from "ui.applet";
import Main from "ui.main";

import Cvc from "gi.Cvc";
import lang from "lang";
import popupMenu from "ui.popupMenu";
import settings from "ui.settings";
import type { Metadata } from "../lib/metadata";

interface Device {
  native: Cvc.MixerUIDevice;
  item: {
    A: popupMenu.PopupMenuItem;
    B: popupMenu.PopupMenuItem;
  };
}

class AudioOutputToggler extends applet.IconApplet {
  selectedDevice = {
    A: -1,
    B: -1,
  };

  selectedInputDevice = {
    A: -1,
    B: -1,
  };

  isDeviceA = true;

  metadata: Metadata;
  settings: settings.AppletSettings;
  menuManager: popupMenu.PopupMenuManager;
  menu: applet.AppletPopupMenu;
  outputDevicesADropdown: popupMenu.PopupSubMenuMenuItem;
  outputDevicesBDropdown: popupMenu.PopupSubMenuMenuItem;
  inputDevicesADropdown: popupMenu.PopupSubMenuMenuItem;
  inputDevicesBDropdown: popupMenu.PopupSubMenuMenuItem;
  _control: Cvc.MixerControl;
  devices: Record<string, Device> = {};
  inputDevices: Record<string, Device> = {};
  inputNoneItem: { A: popupMenu.PopupMenuItem; B: popupMenu.PopupMenuItem };

  outputDeviceA = "";
  outputDeviceB = "";
  inputDeviceA = "";
  inputDeviceB = "";
  toggleKey = "";
  outputDeviceAIcon = "";
  outputDeviceBIcon = "";

  constructor(
    metadata: Metadata,
    orientation: St.Side,
    panelHeight: number,
    instanceId: number
  ) {
    super(orientation, panelHeight, instanceId);

    this.setAllowedLayout(applet.AllowedLayout.BOTH);

    this.metadata = metadata;
    this.settings = new settings.AppletSettings(
      this,
      metadata.uuid,
      instanceId
    );

    this.settings.bind("toggleKey", "toggleKey", () => this._setKeybinding());
    this._setKeybinding();

    this.settings.bind("outputDeviceA", "outputDeviceA");
    this.settings.bind("outputDeviceB", "outputDeviceB");

    this.settings.bind("inputDeviceA", "inputDeviceA");
    this.settings.bind("inputDeviceB", "inputDeviceB");

    this.settings.bind("outputDeviceAIcon", "outputDeviceAIcon");
    this.settings.bind("outputDeviceBIcon", "outputDeviceBIcon");

    this.set_applet_icon_name(this.outputDeviceBIcon);

    this.set_applet_tooltip(_("Toggle Audio Devices"));

    this.menuManager = new popupMenu.PopupMenuManager(this);
    this.menu = new applet.AppletPopupMenu(this, orientation);
    this.menuManager.addMenu(this.menu);

    this.outputDevicesADropdown = new popupMenu.PopupSubMenuMenuItem(
      _("Output A")
    );
    this._applet_context_menu.addMenuItem(this.outputDevicesADropdown);
    this.menu.addMenuItem(this.outputDevicesADropdown);

    this.outputDevicesBDropdown = new popupMenu.PopupSubMenuMenuItem(
      _("Output B")
    );
    this._applet_context_menu.addMenuItem(this.outputDevicesBDropdown);
    this.menu.addMenuItem(this.outputDevicesBDropdown);

    this.inputDevicesADropdown = new popupMenu.PopupSubMenuMenuItem(
      _("Input A")
    );
    this._applet_context_menu.addMenuItem(this.inputDevicesADropdown);
    this.menu.addMenuItem(this.inputDevicesADropdown);

    this.inputDevicesBDropdown = new popupMenu.PopupSubMenuMenuItem(
      _("Input B")
    );
    this._applet_context_menu.addMenuItem(this.inputDevicesBDropdown);
    this.menu.addMenuItem(this.inputDevicesBDropdown);

    const inputNoneA = this.createInputNoneItem("A");
    this.inputDevicesADropdown.menu.addMenuItem(inputNoneA);
    const inputNoneB = this.createInputNoneItem("B");
    this.inputDevicesBDropdown.menu.addMenuItem(inputNoneB);
    this.inputNoneItem = { A: inputNoneA, B: inputNoneB };

    this._control = new Cvc.MixerControl({ name: "Cinnamon Volume Control" });
    this._control.connect("output-added", (owner, id) =>
      this.onDeviceOutputAdded(owner, id)
    );
    this._control.connect("output-removed", (owner, id) =>
      this.onDeviceOutputRemoved(owner, id)
    );
    this._control.connect("input-added", (owner, id) =>
      this.onDeviceInputAdded(owner, id)
    );
    this._control.connect("input-removed", (control, id) =>
      this.onDeviceInputRemoved(control, id)
    );
    this._control.connect("state-changed", () => this._initializeState());

    this._control.open();
  }

  _setKeybinding() {
    Main.keybindingManager.addHotKey(
      "sound-switch-" + this.instance_id,
      this.toggleKey,
      lang.bind(this, () => this.toggleAudioDevice())
    );
  }

  onDeviceOutputAdded(owner: Cvc.MixerControl, id: number) {
    const device = this._control.lookup_output_id(id);

    const itemA = this.createPopupItem(device, id, "A");
    this.outputDevicesADropdown.menu.addMenuItem(itemA);
    const itemB = this.createPopupItem(device, id, "B");
    this.outputDevicesBDropdown.menu.addMenuItem(itemB);

    const deviceIdentifier = device.origin + " - " + device.description;

    if (deviceIdentifier === this.outputDeviceA) {
      itemA.setShowDot(true);
      this.selectedDevice.A = id;
    }

    if (deviceIdentifier === this.outputDeviceB) {
      itemB.setShowDot(true);
      this.selectedDevice.B = id;
    }

    this.devices[id] = {
      native: device,
      item: {
        A: itemA,
        B: itemB,
      },
    };
  }

  createPopupItem(device: Cvc.MixerUIDevice, id: number, type: "A" | "B") {
    const item = new popupMenu.PopupMenuItem(device.description);

    item.connect("activate", () => {
      const prevDevice = this.devices[this.selectedDevice[type]];
      if (prevDevice) {
        prevDevice.item[type].setShowDot(false);
      }

      const device = this.devices[id];
      const native = device.native;
      this.selectedDevice[type] = id;
      device.item[type].setShowDot(id === this.selectedDevice[type]);

      this.settings.setValue(
        "outputDevice" + type,
        native.origin + " - " + native.description
      );

      return Clutter.EVENT_STOP;
    });

    const label = new St.Label({
      text: device.origin,
      x_align: Clutter.ActorAlign.END,
    });
    item.addActor(label, { expand: true });

    return item;
  }

  onDeviceOutputRemoved(control: Cvc.MixerControl, id: number) {
    if (this.devices[id]) {
      this.devices[id].item.A.destroy();
      this.devices[id].item.B.destroy();
    }
    if (this.devices[id]) {
      delete this.devices[id];
    }
  }

  createInputNoneItem(type: "A" | "B") {
    const item = new popupMenu.PopupMenuItem(_("None"));
    item.setShowDot(this.selectedInputDevice[type] === -1);

    item.connect("activate", () => {
      const prevDevice = this.inputDevices[this.selectedInputDevice[type]];
      if (prevDevice) {
        prevDevice.item[type].setShowDot(false);
      }

      this.selectedInputDevice[type] = -1;
      this.inputNoneItem[type].setShowDot(true);

      this.settings.setValue("inputDevice" + type, "");

      return Clutter.EVENT_STOP;
    });

    return item;
  }

  createInputPopupItem(device: Cvc.MixerUIDevice, id: number, type: "A" | "B") {
    const item = new popupMenu.PopupMenuItem(device.description);

    item.connect("activate", () => {
      const prevDevice = this.inputDevices[this.selectedInputDevice[type]];
      if (prevDevice) {
        prevDevice.item[type].setShowDot(false);
      }

      this.selectedInputDevice[type] = id;
      item.setShowDot(true);
      this.inputNoneItem[type].setShowDot(false);

      this.settings.setValue(
        "inputDevice" + type,
        device.origin + " - " + device.description
      );

      return Clutter.EVENT_STOP;
    });

    const label = new St.Label({
      text: device.origin,
      x_align: Clutter.ActorAlign.END,
    });
    item.addActor(label, { expand: true });

    return item;
  }

  onDeviceInputAdded(owner: Cvc.MixerControl, id: number) {
    const device = this._control.lookup_input_id(id);

    const itemA = this.createInputPopupItem(device, id, "A");
    this.inputDevicesADropdown.menu.addMenuItem(itemA);
    const itemB = this.createInputPopupItem(device, id, "B");
    this.inputDevicesBDropdown.menu.addMenuItem(itemB);

    const deviceIdentifier = device.origin + " - " + device.description;

    if (deviceIdentifier === this.inputDeviceA) {
      itemA.setShowDot(true);
      this.selectedInputDevice.A = id;
      this.inputNoneItem.A.setShowDot(false);
    }

    if (deviceIdentifier === this.inputDeviceB) {
      itemB.setShowDot(true);
      this.selectedInputDevice.B = id;
      this.inputNoneItem.B.setShowDot(false);
    }

    this.inputDevices[id] = {
      native: device,
      item: {
        A: itemA,
        B: itemB,
      },
    };
  }

  onDeviceInputRemoved(control: Cvc.MixerControl, id: number) {
    if (this.selectedInputDevice.A === id) {
      this.selectedInputDevice.A = -1;
      this.inputNoneItem.A.setShowDot(true);
    }
    if (this.selectedInputDevice.B === id) {
      this.selectedInputDevice.B = -1;
      this.inputNoneItem.B.setShowDot(true);
    }

    if (this.inputDevices[id]) {
      this.inputDevices[id].item.A.destroy();
      this.inputDevices[id].item.B.destroy();
      delete this.inputDevices[id];
    }
  }

  on_applet_clicked() {
    this.toggleAudioDevice();
    return true;
  }

  toggleAudioDevice() {
    const device = this.isDeviceA ? "A" : "B";
    console.log("Set to " + device);

    this.setOutputDevice(device);
    this.setInputDevice(device);

    this.isDeviceA = !this.isDeviceA;
  }

  setOutputDevice(type: "A" | "B") {
    const newDevice = this.devices[this.selectedDevice[type]];
    this._control.change_output(newDevice.native);

    if (type == "A") {
      this.set_applet_icon_name(this.outputDeviceAIcon);
    } else {
      this.set_applet_icon_name(this.outputDeviceBIcon);
    }
  }

  setInputDevice(type: "A" | "B") {
    const id = this.selectedInputDevice[type];
    if (id === -1) {
      return;
    }

    const device = this.inputDevices[id];
    if (!device) {
      return;
    }

    this._control.change_input(device.native);
  }

  _initializeState() {
    this.setOutputDevice("A");
    this.setInputDevice("A");
    this.isDeviceA = false;
  }
}

function main(
  metadata: Metadata,
  orientation: St.Side,
  panelHeight: number,
  instanceId: number
) {
  console.log("\n".repeat(10));

  return new AudioOutputToggler(metadata, orientation, panelHeight, instanceId);
}

export default main;

/* Settings for the 64-bit machine.
   The usual machine has 1 GB of memory and the emulator reserves 2.3 GB for itself, which a computer allows and a phone does not.
   A phone or tablet, or ?small=1, gets a small machine instead: 128 MB of memory inside a 448 MB reservation (qemu-small.wasm is the same emulator
   with only that reservation changed). The machine's memory can also be set with ?m=512M; the emulator fails above about 1 GB. */
var Module = { preRun: [] };
(() => {
  const q = new URLSearchParams(location.search), small = window.THECLI_SMALL === true || q.get('small') === '1';
  const mem = /^\d{3,4}M$/.test(q.get('m') || '') ? q.get('m') : small ? '128M' : '1024M';
  if (small) Module.INITIAL_MEMORY = 7168 * 65536;
  Module.arguments = [
    '-nographic', '-M', 'pc', '-m', mem, '-accel', small ? 'tcg,tb-size=64' : 'tcg,tb-size=500',
    '-L', '/pack-rom/', '-nic', 'none',
    '-kernel', '/pack-kernel/vmlinuz-virt', '-initrd', '/pack-initramfs/initramfs-virt',
    '-append', 'console=ttyS0 root=/dev/vda noautodetect hostname=thecli quiet nowatchdog',
    '-drive', 'id=test,file=/pack-rootfs/disk-rootfs.img,format=raw,if=none', '-device', 'virtio-blk-pci,drive=test',
    '-virtfs', 'local,path=/.wasmenv,mount_tag=wasm0,security_model=passthrough,id=wasm0',
    '-netdev', 'socket,id=vmnic,connect=localhost:8888', '-device', 'virtio-net-pci,netdev=vmnic'
  ];
  Module.locateFile = function (path) { return '/vm64/' + (small && path === 'qemu-system-x86_64.wasm' ? 'qemu-small.wasm' : path); };
  Module.mainScriptUrlOrBlob = '/vm64/out.js';
})();

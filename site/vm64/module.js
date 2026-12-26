/* Settings for the 64-bit machine. The memory size can be set with ?m=512M (the emulator fails above about 1 GB). */
var Module = { preRun: [] };
Module.arguments = [
  '-nographic', '-M', 'pc', '-m', (/^\d{3,4}M$/.test(new URLSearchParams(location.search).get('m') || '') ? new URLSearchParams(location.search).get('m') : '1024M'), '-accel', 'tcg,tb-size=500',
  '-L', '/pack-rom/', '-nic', 'none',
  '-kernel', '/pack-kernel/vmlinuz-virt', '-initrd', '/pack-initramfs/initramfs-virt',
  '-append', 'console=ttyS0 root=/dev/vda noautodetect hostname=thecli quiet',
  '-drive', 'id=test,file=/pack-rootfs/disk-rootfs.img,format=raw,if=none', '-device', 'virtio-blk-pci,drive=test',
  '-virtfs', 'local,path=/.wasmenv,mount_tag=wasm0,security_model=passthrough,id=wasm0',
  '-netdev', 'socket,id=vmnic,connect=localhost:8888', '-device', 'virtio-net-pci,netdev=vmnic'
];
Module.locateFile = function (path) { return '/vm64/' + path; };
Module.mainScriptUrlOrBlob = '/vm64/out.js';

process.stdout.write("READY\n");
let heartbeatCount = 0;
const timer = setInterval(() => {
  heartbeatCount += 1;
  process.stdout.write(`HEARTBEAT ${heartbeatCount}\n`);
}, 25);
process.on("SIGTERM", () => {
  clearInterval(timer);
  process.stdout.write(`STOPPED ${heartbeatCount}\n`);
  process.exit(0);
});

import { Server } from "node:http";

// Loaded only by the test runner to identify Express and Vite responses.
const token = process.env.OPENGROCERY_TEST_HTTP_TOKEN;
delete process.env.OPENGROCERY_TEST_HTTP_TOKEN;
const emit = Server.prototype.emit;
Server.prototype.emit = function (event, ...args) {
  if (event === "request" && args[0].headers["x-opengrocery-test-probe"] === "1") {
    args[1].setHeader("x-opengrocery-test-ready", token);
  }
  return emit.call(this, event, ...args);
};

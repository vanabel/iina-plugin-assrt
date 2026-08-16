import { registerAutoload } from "./autoload.ts";
import { registerAssrtProvider } from "./provider.ts";

registerAssrtProvider();
registerAutoload();
iina.console.log("Assrt subtitle provider registered");

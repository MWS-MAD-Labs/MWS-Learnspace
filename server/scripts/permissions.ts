import "dotenv/config";
import { runPermissionsCli } from "mws-central-auth/access/cli";
import { permissions } from "../src/permissions";

process.exit(await runPermissionsCli({ application: permissions.application, manifest: permissions.manifest }));

// Compatibility entry point for existing local checkouts.
import {execFileSync} from 'node:child_process'
execFileSync('bash',['scripts/build.sh'],{stdio:'inherit'})

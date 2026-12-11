import { Buffer } from 'buffer';
import process from 'process';
window.Buffer = Buffer;
window.process = window.process || process;
window.global = window;
export { Buffer, process };

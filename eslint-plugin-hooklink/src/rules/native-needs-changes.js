import { nativeRule } from './no-web-only-in-native.js';

// An export the React Native check found works there only with a change, which the message names.
export default nativeRule('needs-changes');

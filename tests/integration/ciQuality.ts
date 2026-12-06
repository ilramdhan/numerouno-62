// CI runners have no GPU (SwiftShader, ~1-2 fps): the 3D specs run at the low quality tier there so full matches
// finish inside their timeouts. Local runs keep the device-picked tier.
export const CI_Q = process.env.CI ? '&quality=low' : '';

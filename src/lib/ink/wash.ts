// The opening ink wash and the blot that eats it away, drawn by a small WebGL shader.
// No images: the wash is layered noise, and the blot is a mirrored (folded) noise field,
// which is why it opens symmetrically like an inkblot.

const FRAGMENT = `
precision highp float;
uniform vec2 u_res; uniform float u_time; uniform float u_p;
float hash(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.-2.*f);
	return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x), mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),u.x), u.y); }
float fbm(vec2 p){ float v=0., a=.5; mat2 m=mat2(1.6,1.2,-1.2,1.6);
	for(int i=0;i<6;i++){ v+=a*noise(p); p=m*p; a*=.5; } return v; }
void main(){
	vec2 uv = gl_FragCoord.xy/u_res;
	vec2 p = (uv-.5)*vec2(u_res.x/u_res.y,1.);
	float t = u_time*.012;

	// the wash: noise warped by noise, so it pools and feathers like wet ink
	vec2 q = vec2(fbm(p*1.3+vec2(0.,t)), fbm(p*1.3+vec2(5.2,1.3-t)));
	vec2 r = vec2(fbm(p*1.7+q*1.8+vec2(1.7,9.2)), fbm(p*1.7+q*1.8+vec2(8.3,2.8)));
	float v = fbm(p*1.1+r*2.2);
	vec3 col = mix(vec3(.07,.075,.085), vec3(.3,.31,.325), smoothstep(.26,.56,v));
	col = mix(col, vec3(.6,.61,.62), smoothstep(.5,.72,v)*.8);
	// tide marks where a wash dried
	col *= 1. - (smoothstep(.01,0.,abs(v-.41)) + .7*smoothstep(.008,0.,abs(v-.53)))*.3;
	col *= mix(.5,1., smoothstep(0.,.3,uv.y)*smoothstep(1.,.65,uv.y));
	col += (hash(gl_FragCoord.xy)-.5)*.03;

	// the blot: holes open from the bottom as u_p rises from 0 to 1
	vec2 mp = vec2(abs(p.x), p.y);
	float m = fbm(mp*2.3+vec2(3.1,7.7)) + (fbm(mp*9.)-.5)*.12;
	float edge = u_p*1.6 - uv.y*.75;
	float a = smoothstep(edge-.01, edge+.01, m);
	col *= 1. - smoothstep(.07,0.,m-edge)*.55;           // ink pools dark at the blot's edge
	float stain = (1.-a)*smoothstep(.05,0.,edge-m)*.2;   // faint grey halo left on the paper
	gl_FragColor = vec4(col*a + vec3(.1)*stain, a+stain);
}`;

export type InkWash = {
	/** False if WebGL isn't available; the scene then falls back to a plain fade. */
	ok: boolean;
	resize(width: number, height: number): void;
	/** progress: 0 = all ink, 1 = paper fully revealed. seconds drives the slow drift. */
	render(progress: number, seconds: number): void;
};

export function createInkWash(canvas: HTMLCanvasElement): InkWash {
	const none: InkWash = { ok: false, resize() {}, render() {} };
	const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false });
	if (!gl) return none;

	const compile = (type: number, source: string) => {
		const shader = gl.createShader(type)!;
		gl.shaderSource(shader, source);
		gl.compileShader(shader);
		return shader;
	};
	const program = gl.createProgram()!;
	gl.attachShader(program, compile(gl.VERTEX_SHADER, 'attribute vec2 a; void main(){ gl_Position=vec4(a,0.,1.); }'));
	gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT));
	gl.linkProgram(program);
	if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return none;

	gl.useProgram(program);
	gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
	gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
	const a = gl.getAttribLocation(program, 'a');
	gl.enableVertexAttribArray(a);
	gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
	const uRes = gl.getUniformLocation(program, 'u_res');
	const uTime = gl.getUniformLocation(program, 'u_time');
	const uP = gl.getUniformLocation(program, 'u_p');

	return {
		ok: true,
		resize(width, height) {
			canvas.width = width;
			canvas.height = height;
			gl.viewport(0, 0, width, height);
		},
		render(progress, seconds) {
			gl.uniform2f(uRes, canvas.width, canvas.height);
			gl.uniform1f(uTime, seconds);
			gl.uniform1f(uP, progress);
			gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
		}
	};
}

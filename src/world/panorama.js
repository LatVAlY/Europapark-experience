import { TextureLoader, RepeatWrapping, LinearFilter } from 'three';
import afternoon from '../assets/kloofendal.jpeg';
import evening from '../assets/qwantani.jpeg';

// Register the photographed sun with the directional light, keeping the analytic
// atmosphere for the solar disc, the horizon and the brightest highlights.
export async function panoramas() {
  const loader = new TextureLoader();
  const maps = await Promise.all([afternoon, evening].map(url => loader.loadAsync(url)));
  maps.forEach(map => { map.wrapS = RepeatWrapping; map.generateMipmaps = false; map.minFilter = LinearFilter; });   /* no mipmaps: where the photo wraps round, the smallest one showed as a thin line down the sky */
  return (sky, i, azimuth) => {
    const dawn = i === 1;
    const uniforms = sky.material.uniforms;
    uniforms.plate = { value: maps[dawn ? 1 : 0] };
    uniforms.offsetU = { value: (dawn ? .59993 : .59505) - azimuth/360 };
    uniforms.offsetV = { value: (dawn ? 3.52 : 2.19)/90 };
    if (sky.material.userData.plate) return;
    sky.material.userData.plate = true;
    sky.material.fragmentShader = 'uniform sampler2D plate; uniform float offsetU, offsetV;\n' +
      sky.material.fragmentShader.replace('gl_FragColor = vec4( retColor, 1.0 );', `
        float alt = asin(clamp(direction.y,0.,1.)) * 2.0 / pi;
        vec2 st = vec2(atan(direction.x,direction.z)/(2.*pi)+offsetU,alt-offsetV*(1.-alt));
        vec3 hdr = texture2D(plate,st).rgb;
        hdr = hdr*hdr*5.4;
        float photo = smoothstep(-.02,.04,alt)*.90;
        gl_FragColor = vec4(mix(retColor*.62,hdr,photo)+vec3(12.*sundisk),1.);
      `);
  };
}

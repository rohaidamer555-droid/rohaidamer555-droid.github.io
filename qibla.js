// My Quran: the direction of the Kaaba. Only the maths, nothing here touches the page.
self.Qibla=(()=>{
'use strict';
const RAD=Math.PI/180,sin=a=>Math.sin(a*RAD),cos=a=>Math.cos(a*RAD),tan=a=>Math.tan(a*RAD);
const KAABA=[21.4225,39.8262];

// degrees from true north, clockwise, along the shortest way over the globe
const from=(lat,lng)=>{const d=KAABA[1]-lng;return (Math.atan2(sin(d),cos(lat)*tan(KAABA[0])-sin(lat)*cos(d))/RAD+360)%360};
const WORDS=['north','north-east','east','south-east','south','south-west','west','north-west'];
const word=b=>WORDS[Math.round(b/45)%8];

// The compass of a phone points to magnetic north, not to true north. drift() says how far beside it, in degrees (+ is east): 3 in Makkah, -12 in New York.
// The numbers are the Earth's magnetic field: World Magnetic Model 2025 (NOAA), for the year 2028. They change slowly: good to about 1 degree until 2033 or so.
const FIELD=[
  -29316,-1382,4481,-2591,2936,-3217,1625,-851,1357,-2417,-45,1245,237,407,-562,890,792,275,38,-122,-264,217,-9,-389,-231,373,44,187,227,-137,-122,-135,48,24,112,64,63,-17,
  80,12,-112,48,-44,-57,16,13,-58,75,80,-77,-47,-9,-13,61,-3,16,23,0,-10,-13,-23,17,-3,23,11,7,-17,-11,4,10,-22,-8,18,11,16,-1,-17,-4,2,5,5,8,-26,3,13,1,7,-3,-2,-13,-5,3,7,
  8,-1,-8,2,-13,10,-1,-6,3,1,0,2,2,-1,6,-1,-9,-1,1,1,-4,1,-4,-3,2,-4,-9];
function drift(lat,lng){
  const s=sin(lat),c=Math.max(cos(lat),1e-3),P=[[1]],D=[[0]],S=[[1]];let north=0,east=0,i=0; // P and D: Legendre functions and their slopes, S: their Schmidt scale
  for(let n=1;n<=10;n++){P[n]=[];D[n]=[];S[n]=[S[n-1][0]*(2*n-1)/n];
    for(let m=0;m<=n;m++){
      if(m)S[n][m]=S[n][m-1]*Math.sqrt((n-m+1)*(m===1?2:1)/(n+m));
      if(m===n){P[n][n]=c*P[n-1][n-1];D[n][n]=c*D[n-1][n-1]+s*P[n-1][n-1]}
      else{const k=n>1?((n-1)**2-m*m)/((2*n-1)*(2*n-3)):0,a=n>1?P[n-2][m]||0:0,b=n>1?D[n-2][m]||0:0;P[n][m]=s*P[n-1][m]-k*a;D[n][m]=s*D[n-1][m]-c*P[n-1][m]-k*b}
      const g=FIELD[i++],h=m?FIELD[i++]:0;
      north+=S[n][m]*(g*cos(m*lng)+h*sin(m*lng))*D[n][m];east+=S[n][m]*m*(g*sin(m*lng)-h*cos(m*lng))*P[n][m]/c;
    }
  }
  return Math.atan2(east,north)/RAD;
}
return {KAABA,from,word,drift};
})();

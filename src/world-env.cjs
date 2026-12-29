require('./StationSquare');require('./Ford');require('./VitokIndustry');require('./VitokGrid');require('./VitokHeat');require('./VitokGas');require('./VitokNature');require('./VitokStarts');require('./VitokBuildings');for(const k of ['Geo','Industry','Courts','Layouts','Sites','Residential','Atlas','Overlay','Trips','Bridges'])require('./'+k);
const p=Geo.prepare(plans[0]);
VitokStarts.prepare(p);module.exports=p;

import type{Point,Polygon}from"geojson";import type{ApiClient,ApiQuery}from"./client";
interface Envelope<T>{data:T;meta?:Record<string,unknown>}
export interface MissionResource{mission_id:string;site_id:string;mission_code:string;mission_title:string;mission_objective:string;planned_start_at?:string|null;planned_end_at?:string|null;actual_start_at?:string|null;actual_end_at?:string|null;status:"planned"|"approved"|"in_progress"|"completed"|"cancelled"|"failed";coverage_target_hectares?:number|null;coverage_completed_hectares?:number|null;planned_coverage?:Polygon;created_by?:string|null;approved_by?:string|null;created_at?:string;updated_at?:string}
export interface TeamMemberResource{mission_team_id:string;mission_id:string;user_id:string;team_role:"pilot"|"observer"|"validator"|"researcher";assigned_at?:string;user_name?:string|null;user_email?:string|null;}
export interface MissionDetail{mission:MissionResource;team:TeamMemberResource[];flight_summary:Record<string,unknown>}
export type MissionWrite=Pick<MissionResource,"site_id"|"mission_code"|"mission_title"|"mission_objective"|"planned_coverage">&{planned_start_at?:string;planned_end_at?:string;coverage_target_hectares?:number};
export interface FlightResource{flight_session_id:string;mission_id:string;drone_id:string;pilot_user_id:string;flight_code:string;flight_mode:"autonomous"|"manual";takeoff_location?:Point|null;landing_location?:Point|null;planned_altitude_meters?:number|null;actual_avg_altitude_meters?:number|null;started_at?:string|null;ended_at?:string|null;flight_duration_minutes?:number|null;status:"planned"|"flying"|"completed"|"aborted"|"failed";quality_status:"pending"|"acceptable"|"rejected"|"needs_recapture";notes?:string|null;created_at?:string;updated_at?:string}
export interface ChecklistResource{checklist_id:string;flight_session_id:string;checked_by:string;checklist_type:"pre_flight"|"post_flight";battery_ok:boolean;weather_ok:boolean;gps_ok:boolean;camera_ok:boolean;lidar_depth_ok:boolean;storage_ok:boolean;overall_status:"passed"|"failed"|"conditional";remarks?:string|null;created_at?:string}
export interface FlightWaypoint{sequence_no:number;location:Point;altitude_meters?:number|null;speed_mps?:number|null;action?:string|null}
export interface FlightDetail{flight:FlightResource;checklists:ChecklistResource[];waypoint_count:number;waypoints:FlightWaypoint[];media_count:number}
export type FlightWrite={drone_id:string;pilot_user_id:string;flight_code:string;flight_mode?:"autonomous"|"manual";planned_altitude_meters?:number|null;notes?:string;waypoints?:WaypointWrite[]};
export interface WaypointWrite{sequence_no:number;location:Point;altitude_meters?:number;speed_mps?:number;action?:"capture"|"turn"|"hover"|"return_home"}
export function normalizeMission(mission:MissionResource):MissionResource{if(!mission)return mission;const isApproved=mission.status==="planned"&&Boolean(mission.approved_by);return isApproved?{...mission,status:"approved"}:mission;}
export function createOperationsApi(client:ApiClient){const unwrap=async<T>(request:Promise<Envelope<T>>)=>(await request).data;return{
 listMissions:async(query:ApiQuery={})=>((await unwrap(client.request<Envelope<MissionResource[]>>("/missions",{query})))).map(normalizeMission),
 createMission:async(body:MissionWrite)=>normalizeMission(await unwrap(client.request<Envelope<MissionResource>>("/missions",{method:"POST",body}))),
 getMission:async(id:string)=>{const detail=await unwrap(client.request<Envelope<MissionDetail>>(`/missions/${id}`));return{...detail,mission:normalizeMission(detail.mission)};},
 updateMission:async(id:string,body:MissionWrite)=>normalizeMission(await unwrap(client.request<Envelope<MissionResource>>(`/missions/${id}`,{method:"PATCH",body}))),
 deleteMission:(id:string)=>client.request<void>(`/missions/${id}`,{method:"DELETE"}),
 setMissionTeam:(id:string,members:Array<{user_id:string;team_role:TeamMemberResource["team_role"]}>)=>unwrap(client.request<Envelope<TeamMemberResource[]>>(`/missions/${id}/team`,{method:"PUT",body:{members}})),
 approveMission:async(id:string,decision:"approved"|"rejected",notes?:string)=>normalizeMission(await unwrap(client.request<Envelope<MissionResource>>(`/missions/${id}/approve`,{method:"POST",body:{decision,...(notes?{notes}:{})}}))),
 startMission:async(id:string,startedAt?:string)=>normalizeMission(await unwrap(client.request<Envelope<MissionResource>>(`/missions/${id}/start`,{method:"POST",body:startedAt?{started_at:startedAt}:{}}))),
 completeMission:async(id:string,endedAt?:string,completionNotes?:string)=>normalizeMission(await unwrap(client.request<Envelope<MissionResource>>(`/missions/${id}/complete`,{method:"POST",body:{...(endedAt?{ended_at:endedAt}:{}),...(completionNotes?{completion_notes:completionNotes}:{})}}))),
 listFlights:(missionId:string,query:ApiQuery={})=>unwrap(client.request<Envelope<FlightResource[]>>(`/missions/${missionId}/flights`,{query})),
 createFlight:(missionId:string,body:FlightWrite)=>unwrap(client.request<Envelope<FlightResource>>(`/missions/${missionId}/flights`,{method:"POST",body})),
 getFlight:(id:string)=>unwrap(client.request<Envelope<FlightDetail>>(`/flights/${id}`)),
 updateFlight:(id:string,body:Partial<FlightWrite>)=>unwrap(client.request<Envelope<FlightResource>>(`/flights/${id}`,{method:"PATCH",body})),
 submitChecklist:(id:string,body:Omit<ChecklistResource,"checklist_id"|"flight_session_id"|"checked_by"|"created_at">)=>unwrap(client.request<Envelope<ChecklistResource>>(`/flights/${id}/checklists`,{method:"POST",body})),
 startFlight:(id:string,startedAt:string,takeoffLocation?:Point)=>unwrap(client.request<Envelope<FlightResource>>(`/flights/${id}/start`,{method:"POST",body:{started_at:startedAt,...(takeoffLocation?{takeoff_location:takeoffLocation}:{})}})),
 completeFlight:(id:string,body:{ended_at:string;landing_location?:Point;actual_avg_altitude_meters?:number;notes?:string})=>unwrap(client.request<Envelope<FlightResource>>(`/flights/${id}/complete`,{method:"POST",body})),
 failFlight:(id:string,status:"aborted"|"failed",reason:string,endedAt?:string)=>unwrap(client.request<Envelope<FlightResource>>(`/flights/${id}/fail`,{method:"POST",body:{status,reason,...(endedAt?{ended_at:endedAt}:{})}})),
 replaceWaypoints:(id:string,waypoints:WaypointWrite[])=>unwrap(client.request<Envelope<{count:number}>>(`/flights/${id}/waypoints`,{method:"PUT",body:{waypoints}})),
};}

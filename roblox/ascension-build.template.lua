--!nocheck
-- ================= ASCENSION BUILDER =================
-- Command Bar: فعّل Multi-line → الصق → Run → بعدها Play (F5)
local Workspace = game:GetService("Workspace")
local Lighting = game:GetService("Lighting")
local StarterPlayer = game:GetService("StarterPlayer")
local V, C, CF = Vector3.new, Color3.fromRGB, CFrame.new

local old = Workspace:FindFirstChild("AscensionStage")
if old then old:Destroy() end
local sps = StarterPlayer:FindFirstChild("StarterPlayerScripts")
if sps then
	local oldScript = sps:FindFirstChild("AscensionShow")
	if oldScript then oldScript:Destroy() end
end

local stage = Instance.new("Folder")
stage.Name = "AscensionStage"
stage.Parent = Workspace

local function part(name, size, pos, color, material)
	local p = Instance.new("Part")
	p.Name = name
	p.Anchored = true
	p.CanCollide = false
	p.CanQuery = false
	p.CastShadow = false
	p.Size = size
	p.Position = pos
	p.Color = color
	p.Material = material or Enum.Material.SmoothPlastic
	p.Parent = stage
	return p
end

-- أرضية
part("Floor", V(240, 2, 240), V(0, -1, 0), C(16, 17, 24), Enum.Material.Slate)
local floorDisc = part("FloorDisc", V(0.4, 92, 92), V(0, 0.05, 0), C(30, 32, 44), Enum.Material.Marble)
floorDisc.Shape = Enum.PartType.Cylinder
floorDisc.CFrame = CF(V(0, 0.05, 0)) * CFrame.Angles(0, 0, math.rad(90))

-- حلقة أرضية من مقاطع (مش قرص)
for i = 1, 56 do
	local a = (i / 56) * math.pi * 2
	local seg = part("RingSeg" .. i, V(1.1, 0.25, 2.6),
		V(math.cos(a) * 15, 0.2, math.sin(a) * 15), C(255, 186, 60), Enum.Material.Neon)
	seg.CFrame = CF(V(math.cos(a) * 15, 0.2, math.sin(a) * 15)) * CFrame.Angles(0, -a, 0)
	seg.Transparency = 0.45
end

-- أعمدة
for i = 1, 8 do
	local a = (i / 8) * math.pi * 2
	local x, z = math.cos(a) * 24, math.sin(a) * 24
	part("Pillar" .. i, V(2.2, 26, 2.2), V(x, 13, z), C(24, 26, 36), Enum.Material.Slate)
	local cap = part("Cap" .. i, V(3.2, 1.2, 3.2), V(x, 26.6, z), C(255, 186, 60), Enum.Material.Neon)
	cap.Transparency = 0.15
	local light = Instance.new("PointLight")
	light.Color = C(255, 186, 60)
	light.Brightness = 1.4
	light.Range = 30
	light.Parent = cap
end

-- إضاءة
Lighting.ClockTime = 0.4
Lighting.Brightness = 1.2
Lighting.GlobalShadows = true
Lighting.EnvironmentDiffuseScale = 0.4
Lighting.EnvironmentSpecularScale = 0.45
Lighting.Ambient = C(52, 50, 64)
Lighting.OutdoorAmbient = C(40, 40, 56)

local function stageLight(name, pos, color, brightness, range)
	if stage:FindFirstChild(name) then return end
	local holder = Instance.new("Part")
	holder.Name = name
	holder.Anchored = true
	holder.CanCollide = false
	holder.CanQuery = false
	holder.CanTouch = false
	holder.Transparency = 1
	holder.Size = Vector3.new(1, 1, 1)
	holder.Position = pos
	holder.Parent = stage
	local l = Instance.new("PointLight")
	l.Color = color
	l.Brightness = brightness
	l.Range = range
	l.Shadows = false
	l.Parent = holder
end
stageLight("FillLight", V(2, 10, 13), C(210, 225, 255), 1.8, 45)
stageLight("RimLightBack", V(0, 9, -11), C(255, 190, 90), 2.2, 45)
stageLight("RimLightLeft", V(-12, 7, 4), C(120, 170, 255), 1.2, 35)

local function ensure(class, name)
	local found = Lighting:FindFirstChild(name)
	if found and found.ClassName == class then return found end
	local ok, inst = pcall(Instance.new, class)
	if not ok or not inst then return nil end
	inst.Name = name
	inst.Parent = Lighting
	return inst
end
local atmo = ensure("Atmosphere", "AscensionAtmosphere")
if atmo then
	atmo.Density = 0.4
	atmo.Color = C(120, 110, 110)
	atmo.Decay = C(40, 30, 20)
	atmo.Glare = 0.5
	atmo.Haze = 2
end
local sky = ensure("Sky", "AscensionSky")
if sky then
	sky.StarCount = 0
	sky.CelestialBodiesShown = false
end

local runtime = [[
__RUNTIME__
]]

local ls = Instance.new("LocalScript")
ls.Name = "AscensionShow"
ls.Source = runtime
if sps then ls.Parent = sps end

print("ASCENSION جاهز — اضغط Play (F5) ثم G لإعادة التحول")

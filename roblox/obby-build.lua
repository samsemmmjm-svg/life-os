--!nocheck
-- ============ RISING TOWER · builder ============
local Workspace = game:GetService("Workspace")
local Lighting = game:GetService("Lighting")
local CollectionService = game:GetService("CollectionService")
local ServerScriptService = game:GetService("ServerScriptService")
local StarterPlayer = game:GetService("StarterPlayer")
local V, C = Vector3.new, Color3.fromRGB

local STAGES = 12
local PER = 6
local RISE = 3.2
local RADIUS = 14
local D_ANGLE = math.rad(34)
local START_ANGLE = math.rad(90)

-- ---------- cleanup ----------
local function wipe(parent, name)
	local found = parent and parent:FindFirstChild(name)
	if found then
		found:Destroy()
	end
end
wipe(Workspace, "RisingTower")
wipe(ServerScriptService, "RisingTowerServer")
local sps = StarterPlayer:FindFirstChild("StarterPlayerScripts")
wipe(sps, "TowerHUD")

-- ---------- palette ----------
local STONE = C(58, 58, 76)
local STONE_DARK = C(32, 32, 46)
local SAFE = C(120, 205, 255)
local SAFE_TOP = C(176, 226, 255)
local WARN = C(255, 200, 70)
local DANGER = C(255, 74, 52)
local GOLD = C(255, 186, 70)
local LAVA = C(255, 92, 22)

local tower = Instance.new("Folder")
tower.Name = "RisingTower"
tower.Parent = Workspace

local function mk(parent, name, size, cf, color, material, transparency, collide)
	local p = Instance.new("Part")
	p.Name = name
	p.Anchored = true
	p.Size = size
	p.CFrame = cf
	p.Color = color
	p.Material = material or Enum.Material.Slate
	p.Transparency = transparency or 0
	p.CanCollide = collide
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	p.Parent = parent
	return p
end

local function neon(parent, name, size, cf, color, transparency)
	local p = mk(parent, name, size, cf, color, Enum.Material.Neon, transparency or 0, false)
	p.CastShadow = false
	return p
end

-- ---------- lighting ----------
Lighting.ClockTime = 18.4
Lighting.Brightness = 1.6
Lighting.Ambient = C(46, 44, 66)
Lighting.OutdoorAmbient = C(52, 48, 78)
Lighting.GlobalShadows = true
Lighting.EnvironmentDiffuseScale = 0.4
Lighting.EnvironmentSpecularScale = 0.5
Lighting.FogColor = C(30, 24, 56)
Lighting.FogEnd = 420
Lighting.FogStart = 140

local function ensure(class, name, parent)
	local found = parent:FindFirstChild(name)
	if found and found.ClassName == class then
		return found
	end
	local ok, inst = pcall(Instance.new, class)
	if not ok or not inst then
		return nil
	end
	inst.Name = name
	inst.Parent = parent
	return inst
end

local atmo = ensure("Atmosphere", "TowerAtmosphere", Lighting)
if atmo then
	atmo.Density = 0.32
	atmo.Color = C(150, 130, 190)
	atmo.Decay = C(60, 40, 80)
	atmo.Glare = 0.35
	atmo.Haze = 1.6
end
local bloom = ensure("BloomEffect", "TowerBloom", Lighting)
if bloom then
	bloom.Intensity = 0.35
	bloom.Size = 24
	bloom.Threshold = 0.92
end
local cc = ensure("ColorCorrectionEffect", "TowerColor", Lighting)
if cc then
	cc.Saturation = 0.1
	cc.Contrast = 0.08
	cc.TintColor = C(255, 250, 245)
end

-- ---------- lobby plaza ----------
local lobbyCF = CFrame.lookAt(V(0, 4, 62), V(0, 4, 0))
mk(tower, "Plaza", V(130, 2, 84), CFrame.new(0, -1, 64), STONE, Enum.Material.Cobblestone, 0, true)
mk(tower, "PlazaTrim", V(126, 0.4, 80), CFrame.new(0, 0.1, 64), STONE_DARK, Enum.Material.Slate, 0, false)

for i = 1, 40 do
	local a = (i / 40) * math.pi * 2
	local p = neon(tower, "Trim" .. i, V(0.5, 0.2, 4),
		CFrame.new(math.cos(a) * 44, 0.3, 64 + math.sin(a) * 30) * CFrame.Angles(0, -a, 0), GOLD, 0.25)
	p.CastShadow = false
end

-- torii gate in front of the tower
local function torii(z)
	mk(tower, "GatePillarL", V(3, 22, 3), CFrame.new(-9, 11, z), C(196, 46, 40), Enum.Material.Wood, 0, true)
	mk(tower, "GatePillarR", V(3, 22, 3), CFrame.new(9, 11, z), C(196, 46, 40), Enum.Material.Wood, 0, true)
	mk(tower, "GateBeam", V(24, 2.4, 3), CFrame.new(0, 22.4, z), C(196, 46, 40), Enum.Material.Wood, 0, true)
	mk(tower, "GateBeam2", V(20, 1.8, 2.4), CFrame.new(0, 18.6, z), C(196, 46, 40), Enum.Material.Wood, 0, true)
	neon(tower, "GateGlow", V(24.6, 0.4, 3.2), CFrame.new(0, 21.1, z), GOLD, 0.15)
end
torii(24)
torii(2)

-- lanterns
local function lantern(pos)
	mk(tower, "LanternPole", V(0.8, 8, 0.8), CFrame.new(pos), STONE_DARK, Enum.Material.Slate, 0, true)
	local glow = neon(tower, "LanternGlow", V(2, 2.4, 2), CFrame.new(pos + V(0, 4.4, 0)), C(255, 152, 60), 0.1)
	local l = Instance.new("PointLight")
	l.Color = C(255, 168, 90)
	l.Brightness = 2
	l.Range = 26
	l.Shadows = false
	l.Parent = glow
end
for _, pos in ipairs({ V(-34, 4, 40), V(34, 4, 40), V(-34, 4, 78), V(34, 4, 78), V(-14, 4, 52), V(14, 4, 52) }) do
	lantern(pos)
end

-- spawn
local spawnPart = Instance.new("SpawnLocation")
spawnPart.Name = "LobbySpawn"
spawnPart.Size = V(16, 1, 16)
spawnPart.CFrame = lobbyCF * CFrame.new(0, -3.4, 0)
spawnPart.Anchored = true
spawnPart.Color = C(120, 205, 255)
spawnPart.Material = Enum.Material.Neon
spawnPart.Transparency = 0.35
spawnPart.Neutral = true
spawnPart.Duration = 0
spawnPart.TopSurface = Enum.SurfaceType.Smooth
spawnPart.BottomSurface = Enum.SurfaceType.Smooth
spawnPart.Parent = tower

-- instruction sign
local signPart = mk(tower, "Sign", V(26, 12, 1), CFrame.new(0, 9, 96), C(22, 22, 34), Enum.Material.Slate, 0, true)
local sg = Instance.new("SurfaceGui")
sg.Face = Enum.NormalId.Front
sg.CanvasSize = Vector2.new(900, 420)
sg.Parent = signPart
local st = Instance.new("TextLabel")
st.Size = UDim2.fromScale(1, 1)
st.BackgroundTransparency = 1
st.Font = Enum.Font.GothamBlack
st.TextScaled = true
st.TextColor3 = C(255, 226, 150)
st.Text = "RISING TOWER\nاقفز بين المنصات · 12 طابق\nسماوي = آمن · أصفر = يختفي · أحمر = موت\nكل طابق فيه نقطة حفظ"
st.Parent = sg

-- ---------- lava floor under the tower ----------
local lava = neon(tower, "LavaFloor", V(40, 1, 40), CFrame.new(0, 0.2, 0), LAVA, 0.12)
lava.Shape = Enum.PartType.Cylinder
lava.CFrame = CFrame.new(0, 0.2, 0) * CFrame.Angles(0, 0, math.rad(90))
lava.CanCollide = false
CollectionService:AddTag(lava, "Kill")
local lavaLight = Instance.new("PointLight")
lavaLight.Color = LAVA
lavaLight.Brightness = 3
lavaLight.Range = 60
lavaLight.Shadows = false
lavaLight.Parent = lava

-- ---------- the spiral ----------
local pathFolder = Instance.new("Folder")
pathFolder.Name = "Path"
pathFolder.Parent = tower

local function stageColor(stage)
	local palettes = {
		{ C(96, 150, 220), C(150, 200, 255) },
		{ C(120, 120, 210), C(170, 170, 255) },
		{ C(80, 170, 190), C(140, 220, 240) },
		{ C(150, 120, 200), C(200, 170, 255) },
	}
	return palettes[(stage - 1) % #palettes + 1]
end

local ang = START_ANGLE
local y = 3.2
local lastPos = V(0, 3, 14)
local checkpoints = {}

local bridge = mk(pathFolder, "Bridge", V(6, 1, 8), CFrame.new(0, 2.4, 19), SAFE_TOP, Enum.Material.SmoothPlastic, 0, true)
CollectionService:AddTag(bridge, "Path")

for stage = 1, STAGES do
	local deep, light = stageColor(stage)
	for k = 1, PER do
		ang = ang + D_ANGLE
		local pos = V(math.cos(ang) * RADIUS, y, math.sin(ang) * RADIUS)
		local size = V(6, 1, 6)
		local pl = mk(pathFolder, string.format("S%d_%d", stage, k), size,
			CFrame.new(pos) * CFrame.Angles(0, -ang, 0), SAFE_TOP, Enum.Material.SmoothPlastic, 0, true)
		neon(pathFolder, "Rim", V(6.4, 0.2, 6.4), CFrame.new(pos + V(0, -0.55, 0)) * CFrame.Angles(0, -ang, 0), deep, 0.2)
		CollectionService:AddTag(pl, "Path")

		if stage >= 4 and k == 3 then
			pl.Color = WARN
			pl:SetAttribute("BlinkOffset", (stage * 0.7) % 3)
			CollectionService:AddTag(pl, "Blink")
		end

		lastPos = pos
		y = y + RISE
	end

	-- checkpoint pad (one step further along the spiral so it never overlaps a platform)
	ang = ang + D_ANGLE
	local cpPos = V(math.cos(ang) * RADIUS, y, math.sin(ang) * RADIUS)
	lastPos = cpPos
	local cpad = mk(pathFolder, "CP" .. stage, V(11, 1, 11),
		CFrame.new(cpPos) * CFrame.Angles(0, -ang, 0), SAFE, Enum.Material.SmoothPlastic, 0, true)
	neon(pathFolder, "CPRim" .. stage, V(11.6, 0.4, 11.6),
		CFrame.new(cpPos + V(0, -0.5, 0)) * CFrame.Angles(0, -ang, 0), GOLD, 0.1)
	cpad:SetAttribute("Stage", stage)
	CollectionService:AddTag(cpad, "Checkpoint")

	local spawnPad = Instance.new("SpawnLocation")
	spawnPad.Name = "Spawn"
	spawnPad.Size = V(8, 1, 8)
	spawnPad.CFrame = CFrame.new(cpPos + V(0, 0.6, 0))
	spawnPad.Anchored = true
	spawnPad.CanCollide = false
	spawnPad.Transparency = 1
	spawnPad.Neutral = true
	spawnPad.Duration = 0
	spawnPad.Parent = cpad

	-- spinning bar on odd stages from 3 onward
	if stage >= 3 and stage % 2 == 1 then
		local bar = neon(pathFolder, "Spin" .. stage, V(1, 1, 17), CFrame.new(cpPos + V(0, 1.1, 0)), DANGER, 0.05)
		bar.CastShadow = false
		bar:SetAttribute("SpinSpeed", 1.0 + stage * 0.06)
		CollectionService:AddTag(bar, "Spin")
		CollectionService:AddTag(bar, "Kill")
		neon(pathFolder, "SpinCore" .. stage, V(2, 2, 2), CFrame.new(cpPos + V(0, 1.1, 0)), GOLD, 0)
	end

	-- lantern marker on every third stage
	if stage % 3 == 0 then
		neon(pathFolder, "Beacon" .. stage, V(1.2, 26, 1.2), CFrame.new(cpPos + V(0, 14, 0)), GOLD, 0.72)
	end

	checkpoints[stage] = cpad
	local y2 = y
	y = y2 + 2.2
end

-- ---------- summit ----------
local summitY = y + 2
local summit = mk(tower, "Summit", V(20, 1.4, 20), CFrame.new(0, summitY, 0), GOLD, Enum.Material.Neon, 0.12, true)
summit.Name = "Summit"
CollectionService:AddTag(summit, "Finish")
mk(tower, "SummitBase", V(24, 2, 24), CFrame.new(0, summitY - 1.6, 0), STONE, Enum.Material.Slate, 0, true)

local beam = neon(tower, "SummitBeam", V(3, 160, 3), CFrame.new(0, summitY + 80, 0), GOLD, 0.86)
beam.CastShadow = false

local statue = mk(tower, "Statue", V(4, 9, 4), CFrame.new(0, summitY + 5.2, 0), C(240, 210, 140), Enum.Material.Marble, 0, true)
mk(tower, "StatueHead", V(3, 3, 3), CFrame.new(0, summitY + 11.2, 0), C(240, 210, 140), Enum.Material.Marble, 0, true)
mk(tower, "StatueArmL", V(1.4, 6, 1.4), CFrame.new(-3.2, summitY + 6, 0), C(240, 210, 140), Enum.Material.Marble, 0, true)
mk(tower, "StatueArmR", V(1.4, 6, 1.4), CFrame.new(3.2, summitY + 6, 0), C(240, 210, 140), Enum.Material.Marble, 0, true)

-- ---------- scripts ----------
local serverSource = [==[
--!nocheck
local CollectionService = game:GetService("CollectionService")
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local Workspace = game:GetService("Workspace")

local tower = Workspace:WaitForChild("RisingTower")
local lobbyCF = tower:WaitForChild("LobbySpawn").CFrame

local spinners = {}
for _, p in ipairs(CollectionService:GetTagged("Spin")) do
	table.insert(spinners, {
		part = p,
		pos = p.Position,
		speed = p:GetAttribute("SpinSpeed") or 1.1,
	})
end

local blinkers = {}
for _, p in ipairs(CollectionService:GetTagged("Blink")) do
	table.insert(blinkers, {
		part = p,
		offset = p:GetAttribute("BlinkOffset") or 0,
	})
end

local function humanoidOf(hit)
	local model = hit:FindFirstAncestorOfClass("Model")
	if not model then
		return nil
	end
	local hum = model:FindFirstChildOfClass("Humanoid")
	if hum and hum.Health > 0 then
		return hum
	end
	return nil
end

for _, p in ipairs(CollectionService:GetTagged("Kill")) do
	p.Touched:Connect(function(hit)
		local hum = humanoidOf(hit)
		if hum then
			hum.Health = 0
		end
	end)
end

RunService.Heartbeat:Connect(function()
	local t = os.clock()
	for _, s in ipairs(spinners) do
		s.part.CFrame = CFrame.new(s.pos) * CFrame.Angles(0, t * s.speed, 0)
	end
	for _, b in ipairs(blinkers) do
		local phase = (t + b.offset) % 3
		local on = phase < 1.9
		b.part.CanCollide = on
		b.part.Transparency = on and 0.05 or 0.82
	end
end)

for _, cp in ipairs(CollectionService:GetTagged("Checkpoint")) do
	local stageNumber = cp:GetAttribute("Stage") or 0
	local spawnPart = cp:FindFirstChild("Spawn")
	cp.Touched:Connect(function(hit)
		local model = hit:FindFirstAncestorOfClass("Model")
		if not model then
			return
		end
		local player = Players:GetPlayerFromCharacter(model)
		if not player then
			return
		end
		local ls = player:FindFirstChild("leaderstats")
		local counter = ls and ls:FindFirstChild("Stage")
		if counter and stageNumber > counter.Value then
			counter.Value = stageNumber
		end
		if spawnPart then
			player.RespawnLocation = spawnPart
		end
	end)
end

for _, fin in ipairs(CollectionService:GetTagged("Finish")) do
	fin.Touched:Connect(function(hit)
		local model = hit:FindFirstAncestorOfClass("Model")
		if not model then
			return
		end
		local player = Players:GetPlayerFromCharacter(model)
		if not player then
			return
		end
		local ls = player:FindFirstChild("leaderstats")
		local finishes = ls and ls:FindFirstChild("Finishes")
		if finishes then
			finishes.Value = finishes.Value + 1
		end
		task.wait(0.25)
		local char = player.Character
		if char and char:FindFirstChild("HumanoidRootPart") then
			char:PivotTo(lobbyCF * CFrame.new(0, 3, 0))
		end
	end)
end

local function setupPlayer(player)
	if player:FindFirstChild("leaderstats") then
		return
	end
	local ls = Instance.new("Folder")
	ls.Name = "leaderstats"
	ls.Parent = player
	local stage = Instance.new("IntValue")
	stage.Name = "Stage"
	stage.Value = 0
	stage.Parent = ls
	local fin = Instance.new("IntValue")
	fin.Name = "Finishes"
	fin.Value = 0
	fin.Parent = ls

	player.CharacterAdded:Connect(function(char)
		local hum = char:WaitForChild("Humanoid")
		hum.Died:Connect(function()
			task.delay(0.4, function()
				if player.Parent then
					pcall(function()
						player:LoadCharacter()
					end)
				end
			end)
		end)
	end)
end

Players.PlayerAdded:Connect(setupPlayer)
for _, player in ipairs(Players:GetPlayers()) do
	task.spawn(setupPlayer, player)
end
]==]
local hudSource = [==[
--!nocheck
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local player = Players.LocalPlayer

local gui = Instance.new("ScreenGui")
gui.Name = "TowerHUD"
gui.ResetOnSpawn = false
gui.IgnoreGuiInset = true
gui.DisplayOrder = 30
gui.Parent = player:WaitForChild("PlayerGui")

local stageLabel = Instance.new("TextLabel")
stageLabel.AnchorPoint = Vector2.new(0, 0)
stageLabel.Position = UDim2.new(0, 24, 0, 64)
stageLabel.Size = UDim2.new(0, 320, 0, 52)
stageLabel.BackgroundTransparency = 1
stageLabel.Font = Enum.Font.GothamBlack
stageLabel.TextScaled = true
stageLabel.TextXAlignment = Enum.TextXAlignment.Left
stageLabel.TextColor3 = Color3.fromRGB(255, 226, 150)
stageLabel.TextStrokeTransparency = 0.55
stageLabel.Text = "FLOOR 0 / 12"
stageLabel.Parent = gui

local timeLabel = Instance.new("TextLabel")
timeLabel.AnchorPoint = Vector2.new(0, 0)
timeLabel.Position = UDim2.new(0, 24, 0, 112)
timeLabel.Size = UDim2.new(0, 220, 0, 32)
timeLabel.BackgroundTransparency = 1
timeLabel.Font = Enum.Font.GothamMedium
timeLabel.TextScaled = true
timeLabel.TextXAlignment = Enum.TextXAlignment.Left
timeLabel.TextColor3 = Color3.fromRGB(200, 220, 255)
timeLabel.TextTransparency = 0.25
timeLabel.Text = "0:00"
timeLabel.Parent = gui

local startTime = os.clock()

RunService.RenderStepped:Connect(function()
	local ls = player:FindFirstChild("leaderstats")
	local stage = ls and ls:FindFirstChild("Stage")
	local value = stage and stage.Value or 0
	stageLabel.Text = string.format("FLOOR %d / 12", value)
	local elapsed = math.floor(os.clock() - startTime)
	local mins = math.floor(elapsed / 60)
	local secs = elapsed % 60
	timeLabel.Text = string.format("%d:%02d", mins, secs)
end)

]==]

local server = Instance.new("Script")
server.Name = "RisingTowerServer"
server.Source = serverSource
server.Parent = ServerScriptService

if sps then
	local hud = Instance.new("LocalScript")
	hud.Name = "TowerHUD"
	hud.Source = hudSource
	hud.Parent = sps
end

print(string.format("RISING TOWER built — %d stages, summit at %.0f studs. Press F5.", STAGES, summitY))

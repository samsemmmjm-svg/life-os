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
--!nocheck
-- Ascension · Super-Saiyan style transformation (LocalScript / StarterPlayerScripts)
local Players = game:GetService("Players")
local TweenService = game:GetService("TweenService")
local RunService = game:GetService("RunService")
local Lighting = game:GetService("Lighting")
local UserInputService = game:GetService("UserInputService")

local player = Players.LocalPlayer
local cam = workspace.CurrentCamera

local GOLD = Color3.fromRGB(255, 178, 34)
local GOLD_LIGHT = Color3.fromRGB(255, 222, 120)
local GOLD_DARK = Color3.fromRGB(196, 118, 12)
local WHITE = Color3.fromRGB(255, 250, 236)

local BUSY = false
local fx = Instance.new("Folder")
fx.Name = "AscensionFX"
fx.Parent = workspace

-- ============ helpers ============
local function neow(size, cf, color, trans, material)
	local p = Instance.new("Part")
	p.Anchored = true
	p.CanCollide = false
	p.CanQuery = false
	p.CanTouch = false
	p.CastShadow = false
	p.Material = material or Enum.Material.Neon
	p.Color = color
	p.Size = size
	p.CFrame = cf
	p.Transparency = trans or 0
	p.Parent = fx
	return p
end

local function ringBurst(radius, y, life, color)
	local segs = math.clamp(math.floor(radius * 7), 40, 90)
	local w = math.max(0.35, radius * 0.045)
	local items = {}
	for i = 1, segs do
		local a = (i / segs) * math.pi * 2
		local cf = CFrame.new(math.cos(a) * radius, y, math.sin(a) * radius) * CFrame.Angles(0, -a, 0)
		items[#items + 1] = { p = neow(Vector3.new(w, 0.18, radius * 0.11), cf, color, 0.25), a = a }
	end
	for _, it in ipairs(items) do
		local a = it.a
		local endR = radius * 2.4
		TweenService:Create(it.p, TweenInfo.new(life, Enum.EasingStyle.Quint, Enum.EasingDirection.Out), {
			CFrame = CFrame.new(math.cos(a) * endR, y, math.sin(a) * endR) * CFrame.Angles(0, -a, 0),
			Size = Vector3.new(w * 0.25, 0.1, radius * 0.3),
			Transparency = 1,
		}):Play()
	end
	task.delay(life + 0.3, function()
		for _, it in ipairs(items) do
			it.p:Destroy()
		end
	end)
end

local function sphereBurst(pos, size, life, color, startTrans)
	local p = Instance.new("Part")
	p.Shape = Enum.PartType.Ball
	p.Anchored = true
	p.CanCollide = false
	p.CanQuery = false
	p.CastShadow = false
	p.Material = Enum.Material.Neon
	p.Color = color
	p.Size = Vector3.new(1, 1, 1)
	p.CFrame = CFrame.new(pos)
	p.Transparency = startTrans or 0.55
	p.Parent = fx
	TweenService:Create(p, TweenInfo.new(life, Enum.EasingStyle.Exponential, Enum.EasingDirection.Out), {
		Size = Vector3.new(size, size, size),
		Transparency = 1,
	}):Play()
	task.delay(life + 0.15, function()
		p:Destroy()
	end)
end

-- ============ hair: thin tapered strands, not bricks ============
local function buildHair(head)
	local folder = Instance.new("Folder")
	folder.Name = "SSJHair"
	local base = head.CFrame
	local parts = {}

	local function strand(localPos, localDir, len, thick, color)
		local p = Instance.new("Part")
		p.Name = "Strand"
		p.Size = Vector3.new(1, 1, 1)
		p.Color = color
		p.Material = Enum.Material.SmoothPlastic
		p.CanCollide = false
		p.CanQuery = false
		p.CanTouch = false
		p.CastShadow = false
		p.Massless = true
		p.Anchored = false
		p.Transparency = 1
		local m = Instance.new("SpecialMesh")
		m.MeshType = Enum.MeshType.Sphere
		m.Scale = Vector3.new(thick, len, thick)
		m.Parent = p
		local worldPos = base * localPos
		local worldDir = base:VectorToWorldSpace(localDir)
		p.CFrame = CFrame.lookAt(worldPos, worldPos + worldDir) * CFrame.Angles(math.rad(-90), 0, 0)
		p.Parent = folder
		local w = Instance.new("WeldConstraint")
		w.Part0 = head
		w.Part1 = p
		w.Parent = p
		parts[#parts + 1] = p
		return p
	end

	-- skull cap: covers back + crown, leaves the face clear
	do
		local p = Instance.new("Part")
		p.Name = "Cap"
		p.Size = Vector3.new(1, 1, 1)
		p.Color = GOLD
		p.Material = Enum.Material.SmoothPlastic
		p.CanCollide = false
		p.CanQuery = false
		p.CastShadow = false
		p.Massless = true
		p.Anchored = false
		p.Transparency = 1
		local m = Instance.new("SpecialMesh")
		m.MeshType = Enum.MeshType.Sphere
		m.Scale = Vector3.new(head.Size.X * 1.16, head.Size.Y * 1.2, head.Size.Z * 1.18)
		m.Parent = p
		p.CFrame = base * CFrame.new(0, head.Size.Y * 0.12, -head.Size.Z * 0.16)
		p.Parent = folder
		local w = Instance.new("WeldConstraint")
		w.Part0 = head
		w.Part1 = p
		w.Parent = p
		parts[#parts + 1] = p
		local light = Instance.new("PointLight")
		light.Color = GOLD_LIGHT
		light.Brightness = 2.1
		light.Range = 16
		light.Shadows = false
		light.Parent = p
	end

	-- crown fan
	local crown = 26
	for i = 1, crown do
		local a = (i / crown) * math.pi * 2 + math.random() * 0.12
		local tilt = math.rad(18 + math.random() * 30)
		local r = 0.3 + math.random() * 0.2
		local len = 2.1 + math.random() * 1.1
		local thick = 0.42 + math.random() * 0.16
		local lp = CFrame.new(math.cos(a) * r, head.Size.Y * 0.5 + math.random() * 0.15, math.sin(a) * r)
		local dir = Vector3.new(math.sin(tilt) * math.cos(a), math.cos(tilt), math.sin(tilt) * math.sin(a))
		strand(lp, dir, len, thick, (i % 3 == 0) and GOLD_LIGHT or GOLD)
	end

	-- mid layer
	local mid = 22
	for i = 1, mid do
		local a = (i / mid) * math.pi * 2 + 0.14
		local tilt = math.rad(48 + math.random() * 22)
		local r = 0.6 + math.random() * 0.16
		local len = 1.6 + math.random() * 0.8
		local thick = 0.4 + math.random() * 0.14
		local lp = CFrame.new(math.cos(a) * r, head.Size.Y * 0.34, math.sin(a) * r)
		local dir = Vector3.new(math.sin(tilt) * math.cos(a), math.cos(tilt), math.sin(tilt) * math.sin(a))
		strand(lp, dir, len, thick, (i % 4 == 0) and GOLD_LIGHT or GOLD)
	end

	-- side + back layer (skips the face arc)
	local low = 18
	for i = 1, low do
		local a = (i / low) * math.pi * 2 + 0.3
		local isFront = math.cos(a) > 0.62 and math.abs(math.sin(a)) < 0.78
		if not isFront then
			local tilt = math.rad(74 + math.random() * 18)
			local r = 0.85 + math.random() * 0.12
			local len = 1.25 + math.random() * 0.7
			local thick = 0.34 + math.random() * 0.12
			local lp = CFrame.new(math.cos(a) * r, head.Size.Y * 0.26, math.sin(a) * r)
			local dir = Vector3.new(math.sin(tilt) * math.cos(a), math.cos(tilt), math.sin(tilt) * math.sin(a))
			strand(lp, dir, len, thick, (i % 5 == 0) and GOLD_DARK or GOLD)
		end
	end

	-- front bangs, hanging over the forehead
	local bangs = 9
	for i = 1, bangs do
		local t = (i - 0.5) / bangs
		local x = (t - 0.5) * head.Size.X * 0.85
		local len = 0.95 + math.random() * 0.45
		local lp = CFrame.new(x, head.Size.Y * 0.44, head.Size.Z * 0.4)
		local dir = Vector3.new(x * 0.55, -0.5 - math.random() * 0.35, 1).Unit
		strand(lp, dir, len, 0.28 + math.random() * 0.1, (i % 3 == 0) and GOLD_LIGHT or GOLD)
	end

	folder.Parent = head.Parent or workspace
	return { folder = folder, parts = parts }
end

local function fadeHair(hair, target, time)
	for _, p in ipairs(hair.parts) do
		if p.Parent then
			TweenService:Create(p, TweenInfo.new(time or 0.3), { Transparency = target }):Play()
		end
	end
end

-- ============ ui ============
local gui = Instance.new("ScreenGui")
gui.Name = "AscensionUI"
gui.IgnoreGuiInset = true
gui.ResetOnSpawn = false
gui.DisplayOrder = 60
gui.Parent = player:WaitForChild("PlayerGui")

local fade = Instance.new("Frame")
fade.Size = UDim2.fromScale(1, 1)
fade.BackgroundColor3 = Color3.new(0, 0, 0)
fade.BorderSizePixel = 0
fade.ZIndex = 10
fade.Parent = gui

local flash = Instance.new("Frame")
flash.Size = UDim2.fromScale(1, 1)
flash.BackgroundColor3 = Color3.fromRGB(255, 252, 240)
flash.BackgroundTransparency = 1
flash.BorderSizePixel = 0
flash.ZIndex = 12
flash.Parent = gui

local barTop = Instance.new("Frame")
barTop.Size = UDim2.fromScale(1, 0.1)
barTop.Position = UDim2.fromScale(0, -0.1)
barTop.BackgroundColor3 = Color3.new(0, 0, 0)
barTop.BorderSizePixel = 0
barTop.ZIndex = 9
barTop.Parent = gui
local barBot = barTop:Clone()
barBot.Position = UDim2.fromScale(0, 1)
barBot.Parent = gui

local title = Instance.new("TextLabel")
title.AnchorPoint = Vector2.new(0.5, 0.5)
title.Position = UDim2.fromScale(0.5, 0.44)
title.Size = UDim2.fromScale(0.9, 0.12)
title.BackgroundTransparency = 1
title.Font = Enum.Font.GothamBlack
title.TextScaled = true
title.TextColor3 = GOLD_LIGHT
title.TextTransparency = 1
title.TextStrokeTransparency = 1
title.TextStrokeColor3 = Color3.fromRGB(70, 30, 0)
title.Text = "GOLDEN ASCENSION"
title.ZIndex = 11
title.Parent = gui

local sub = Instance.new("TextLabel")
sub.AnchorPoint = Vector2.new(0.5, 0.5)
sub.Position = UDim2.fromScale(0.5, 0.545)
sub.Size = UDim2.fromScale(0.9, 0.032)
sub.BackgroundTransparency = 1
sub.Font = Enum.Font.GothamMedium
sub.TextScaled = true
sub.TextColor3 = WHITE
sub.TextTransparency = 1
sub.Text = "POWER  AWAKENS"
sub.ZIndex = 11
sub.Parent = gui

-- ============ post fx ============
local function ensure(class, name)
	local found = Lighting:FindFirstChild(name)
	if found and found.ClassName == class then
		return found
	end
	local ok, inst = pcall(Instance.new, class)
	if not ok or not inst then
		return nil
	end
	inst.Name = name
	inst.Parent = Lighting
	return inst
end

local bloom = ensure("BloomEffect", "AscensionBloom")
if bloom then
	bloom.Intensity = 0.25
	bloom.Size = 22
	bloom.Threshold = 0.96
end
local cc = ensure("ColorCorrectionEffect", "AscensionColor")
if cc then
	cc.Saturation = 0
	cc.Contrast = 0
	cc.Brightness = 0
	cc.TintColor = Color3.fromRGB(255, 255, 255)
end
local dof = ensure("DepthOfFieldEffect", "AscensionDoF")
if dof then
	dof.FarIntensity = 0.25
	dof.FocusDistance = 26
	dof.InFocusRadius = 14
	dof.NearIntensity = 0.12
end

-- ============ aura ============
local function auraEmitters(character)
	local torso = character:FindFirstChild("UpperTorso") or character:FindFirstChild("Torso")
		or character:FindFirstChild("HumanoidRootPart")
	local made = {}
	if not torso then
		return made
	end

	local function emitter(props)
		local ok, e = pcall(function()
			local em = Instance.new("ParticleEmitter")
			em.Texture = props.texture
			em.LightEmission = props.emission or 1
			em.LightInfluence = 0
			em.Color = props.color
			em.Size = props.size
			em.Transparency = props.transparency
			em.Lifetime = props.lifetime
			em.Speed = props.speed
			em.SpreadAngle = props.spread
			em.Acceleration = props.accel
			em.Drag = props.drag
			em.Rotation = NumberRange.new(0, 360)
			em.RotSpeed = NumberRange.new(-90, 90)
			em.ZOffset = props.zoffset
			em.EmissionDirection = Enum.NormalId.Top
			em.Rate = 0
			em.Enabled = false
			em.Parent = torso
			return em
		end)
		if ok and e then
			made[#made + 1] = e
		end
	end

	-- thin golden sparks: small, short lived, mostly transparent so they read as energy, not paint
	emitter({
		texture = "rbxasset://textures/particles/sparkles_main.dds",
		color = ColorSequence.new(GOLD_LIGHT, GOLD),
		size = NumberSequence.new({
			NumberSequenceKeypoint.new(0, 0.5),
			NumberSequenceKeypoint.new(0.4, 1.1),
			NumberSequenceKeypoint.new(1, 0),
		}),
		transparency = NumberSequence.new({
			NumberSequenceKeypoint.new(0, 0.75),
			NumberSequenceKeypoint.new(0.35, 0.25),
			NumberSequenceKeypoint.new(1, 1),
		}),
		lifetime = NumberRange.new(0.35, 0.85),
		speed = NumberRange.new(9, 17),
		spread = Vector2.new(26, 26),
		accel = Vector3.new(0, 16, 0),
		drag = 2.5,
		zoffset = -1,
	})

	-- faint haze hugging the body
	emitter({
		texture = "rbxasset://textures/particles/smoke_main.dds",
		color = ColorSequence.new(Color3.fromRGB(255, 196, 96), Color3.fromRGB(150, 84, 18)),
		size = NumberSequence.new({
			NumberSequenceKeypoint.new(0, 1),
			NumberSequenceKeypoint.new(1, 2.1),
		}),
		transparency = NumberSequence.new({
			NumberSequenceKeypoint.new(0, 0.94),
			NumberSequenceKeypoint.new(0.5, 0.82),
			NumberSequenceKeypoint.new(1, 1),
		}),
		lifetime = NumberRange.new(0.7, 1.4),
		speed = NumberRange.new(3, 7),
		spread = Vector2.new(40, 40),
		accel = Vector3.new(0, 9, 0),
		drag = 1.5,
		emission = 0.5,
		zoffset = -2,
	})
	return made
end

-- ============ bolts / rocks / camera ============
local bolts = {}
local boltActive = false
local function makeBolts(center)
	for i = 1, 6 do
		bolts[i] = neow(Vector3.new(0.16, 6, 0.16), CFrame.new(center), WHITE, 1)
	end
end

local rocks = {}
local rockSpin = false
local function makeRocks(center, groundY)
	for i = 1, 16 do
		local a = (i / 16) * math.pi * 2 + math.random() * 0.25
		local r = 3.2 + math.random() * 3.4
		local s = 0.35 + math.random() * 0.7
		local p = Instance.new("Part")
		p.Anchored = true
		p.CanCollide = false
		p.CanQuery = false
		p.CastShadow = true
		p.Material = Enum.Material.Slate
		p.Color = Color3.fromRGB(58, 54, 52)
		p.Size = Vector3.new(s, s * (0.7 + math.random() * 0.6), s)
		p.CFrame = CFrame.new(center.X + math.cos(a) * r, groundY + 0.2, center.Z + math.sin(a) * r)
			* CFrame.Angles(math.random() * 3, math.random() * 3, math.random() * 3)
		p.Parent = fx
		rocks[#rocks + 1] = { p = p, base = p.CFrame, phase = math.random() * 6, lift = 1.5 + math.random() * 2.5 }
	end
end

local shaking = 0
local function shakeCam(amount, time)
	shaking = amount
	task.delay(time or 0.4, function()
		shaking = 0
	end)
end

local function cinematicCamera(cf, fov, time, style)
	local info = TweenInfo.new(time or 1.2, style or Enum.EasingStyle.Cubic, Enum.EasingDirection.InOut)
	TweenService:Create(cam, info, { CFrame = cf, FieldOfView = fov }):Play()
end

RunService.RenderStepped:Connect(function()
	local t = os.clock()
	if boltActive then
		for i, b in ipairs(bolts) do
			if b.Parent then
				local a = math.random() * math.pi * 2
				local r = 2 + math.random() * 2.6
				b.CFrame = CFrame.new(math.cos(a) * r, b.Position.Y, math.sin(a) * r)
					* CFrame.Angles(math.random(-30, 30) * 0.017, a, math.random(-30, 30) * 0.017)
				b.Transparency = (math.noise(t * 10 + i) > 0.15) and 0.2 or 1
			end
		end
	end
	if rockSpin then
		for _, r in ipairs(rocks) do
			if r.p.Parent then
				local lift = r.lift * math.min(1, math.max(0, (t - r.phase) % 100))
				r.p.CFrame = r.base * CFrame.new(0, lift + math.sin(t * 1.7 + r.phase) * 0.5, 0)
					* CFrame.Angles(0, t * 0.5 + r.phase, t * 0.3)
			end
		end
	end
	if shaking > 0 then
		cam.CFrame = cam.CFrame * CFrame.new(
			math.noise(t * 14) * shaking,
			math.noise(t * 14 + 40) * shaking,
			math.noise(t * 14 + 80) * shaking
		)
	end
end)

-- ============ the sequence ============
local function ascend()
	if BUSY then
		return
	end
	BUSY = true

	local character = player.Character or player.CharacterAdded:Wait()
	local hum = character:WaitForChild("Humanoid")
	local root = character:WaitForChild("HumanoidRootPart")
	local head = character:FindFirstChild("Head")

	root.CFrame = CFrame.lookAt(Vector3.new(0, root.Position.Y, 0), Vector3.new(0, root.Position.Y, 30))
	task.wait(0.1)

	local headPos = (head and head.Position) or (root.Position + Vector3.new(0, 1.6, 0))
	local center = root.Position

	local groundY = center.Y - 3
	pcall(function()
		local params = RaycastParams.new()
		params.FilterType = Enum.RaycastFilterType.Exclude
		params.FilterDescendantsInstances = { character, fx }
		local hit = workspace:Raycast(center + Vector3.new(0, 1, 0), Vector3.new(0, -40, 0), params)
		if hit then
			groundY = hit.Position.Y
		end
	end)

	hum.WalkSpeed = 0
	pcall(function() hum.JumpPower = 0 end)
	hum.AutoRotate = false
	cam.CameraType = Enum.CameraType.Scriptable
	cam.FieldOfView = 55

	local emitters = auraEmitters(character)
	makeBolts(center)
	makeRocks(center, groundY)
	local hair = head and buildHair(head) or nil

	local highlight = nil
	pcall(function()
		highlight = Instance.new("Highlight")
		highlight.FillTransparency = 1
		highlight.OutlineTransparency = 1
		highlight.OutlineColor = GOLD_LIGHT
		highlight.DepthMode = Enum.HighlightDepthMode.Occluded
		highlight.Parent = character
	end)

	-- intro
	fade.BackgroundTransparency = 0
	TweenService:Create(fade, TweenInfo.new(0.8), { BackgroundTransparency = 0.12 }):Play()
	TweenService:Create(barTop, TweenInfo.new(0.7), { Position = UDim2.fromScale(0, 0) }):Play()
	TweenService:Create(barBot, TweenInfo.new(0.7), { Position = UDim2.fromScale(0, 0.9) }):Play()

	-- shot 1: eye-level wide
	cinematicCamera(CFrame.lookAt(Vector3.new(0.5, headPos.Y + 0.2, 15), Vector3.new(0, headPos.Y - 0.4, 0)), 52, 0.1)
	task.wait(1.2)

	-- shot 2: slow orbit, stays at eye level
	for step = 1, 44 do
		local t = step / 44
		local ang = math.rad(-24 + t * 48)
		local r = 12.5 - t * 2
		cam.CFrame = CFrame.lookAt(
			Vector3.new(math.sin(ang) * r, headPos.Y - 0.15 + t * 0.35, math.cos(ang) * r),
			Vector3.new(0, headPos.Y - 0.5, 0)
		)
		task.wait(0.05)
	end

	-- charge
	for _, e in ipairs(emitters) do
		e.Enabled = true
		e.Rate = 40
	end
	boltActive = true
	rockSpin = true
	local startT = os.clock()
	for _, r in ipairs(rocks) do
		r.phase = 0
	end
	if cc then
		TweenService:Create(cc, TweenInfo.new(2.4), { Saturation = -0.3, Contrast = 0.16 }):Play()
	end
	if bloom then
		TweenService:Create(bloom, TweenInfo.new(2.4), { Intensity = 0.5 }):Play()
	end
	for i = 1, 12 do
		shakeCam(0.02 + i * 0.007, 0.35)
		task.wait(0.11)
	end

	-- tease: hair flickers in, out, in
	if hair then
		fadeHair(hair, 0.55, 0.16)
		task.wait(0.22)
		fadeHair(hair, 1, 0.16)
		task.wait(0.3)
		fadeHair(hair, 0.4, 0.12)
		task.wait(0.14)
		fadeHair(hair, 1, 0.12)
	end
	if highlight then
		TweenService:Create(highlight, TweenInfo.new(0.18), { OutlineTransparency = 0.4 }):Play()
		task.wait(0.26)
		TweenService:Create(highlight, TweenInfo.new(0.18), { OutlineTransparency = 1 }):Play()
	end
	task.wait(0.25)

	-- peak
	local burstPos = center + Vector3.new(0, 1.2, 0)
	flash.BackgroundTransparency = 0
	sphereBurst(burstPos, 18, 0.45, WHITE, 0.45)
	ringBurst(5, groundY + 0.15, 1.1, WHITE)
	ringBurst(8, groundY + 0.3, 1.4, GOLD)
	shakeCam(0.14, 0.6)
	if dof then
		TweenService:Create(dof, TweenInfo.new(0.25), { FocusDistance = 12, InFocusRadius = 5 }):Play()
	end
	cinematicCamera(CFrame.lookAt(Vector3.new(0.6, headPos.Y + 0.5, 7.5), Vector3.new(0, headPos.Y, 0)), 78, 0.12)
	task.delay(0.05, function()
		cinematicCamera(CFrame.lookAt(Vector3.new(0.6, headPos.Y + 0.2, 8.5), Vector3.new(0, headPos.Y - 0.2, 0)), 40, 0.45, Enum.EasingStyle.Exponential)
	end)
	TweenService:Create(flash, TweenInfo.new(0.28), { BackgroundTransparency = 1 }):Play()

	if hair then
		fadeHair(hair, 0, 0.26)
	end
	if highlight then
		TweenService:Create(highlight, TweenInfo.new(0.25), { OutlineTransparency = 0.2 }):Play()
	end
	if cc then
		TweenService:Create(cc, TweenInfo.new(0.4), { Saturation = 0.35, Contrast = 0.14, Brightness = 0.03, TintColor = Color3.fromRGB(255, 246, 224) }):Play()
	end
	if bloom then
		TweenService:Create(bloom, TweenInfo.new(0.4), { Intensity = 1.1, Threshold = 0.97 }):Play()
	end
	for _, e in ipairs(emitters) do
		e.Rate = 110
	end

	task.wait(0.75)

	-- shot 4: face close-up
	cinematicCamera(CFrame.lookAt(Vector3.new(1.1, headPos.Y + 0.15, 3.1), Vector3.new(0, headPos.Y - 0.1, 0)), 32, 0.7)
	task.wait(1.3)

	-- shot 5: pull back wide
	cinematicCamera(CFrame.lookAt(Vector3.new(0, headPos.Y - 0.3, 13.5), Vector3.new(0, headPos.Y - 0.6, 0)), 48, 1.5)
	shakeCam(0.05, 0.8)
	task.wait(0.7)

	TweenService:Create(title, TweenInfo.new(0.6, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), {
		TextTransparency = 0,
		TextStrokeTransparency = 0.75,
	}):Play()
	task.wait(0.4)
	TweenService:Create(sub, TweenInfo.new(0.6), { TextTransparency = 0.25 }):Play()
	task.wait(2.2)

	-- outro
	TweenService:Create(title, TweenInfo.new(0.7), { TextTransparency = 1, TextStrokeTransparency = 1 }):Play()
	TweenService:Create(sub, TweenInfo.new(0.7), { TextTransparency = 1 }):Play()
	TweenService:Create(barTop, TweenInfo.new(0.7), { Position = UDim2.fromScale(0, -0.1) }):Play()
	TweenService:Create(barBot, TweenInfo.new(0.7), { Position = UDim2.fromScale(0, 1) }):Play()
	task.wait(0.6)
	TweenService:Create(fade, TweenInfo.new(0.8), { BackgroundTransparency = 1 }):Play()
	task.wait(0.8)

	cam.CameraType = Enum.CameraType.Custom
	cam.FieldOfView = 70
	hum.WalkSpeed = 16
	hum.JumpPower = 50
	hum.AutoRotate = true

	if cc then
		TweenService:Create(cc, TweenInfo.new(1.2), { Saturation = 0.15, Contrast = 0.04, Brightness = 0 }):Play()
	end
	if bloom then
		TweenService:Create(bloom, TweenInfo.new(1.2), { Intensity = 0.3 }):Play()
	end
	if dof then
		TweenService:Create(dof, TweenInfo.new(1.2), { FocusDistance = 26, InFocusRadius = 14 }):Play()
	end

	boltActive = false
	for _, b in ipairs(bolts) do
		b.Transparency = 1
	end
	for _, e in ipairs(emitters) do
		e.Rate = 25
	end

	task.delay(20, function()
		for _, e in ipairs(emitters) do
			e.Enabled = false
		end
		for _, r in ipairs(rocks) do
			r.p:Destroy()
		end
		for _, b in ipairs(bolts) do
			b:Destroy()
		end
	end)

	BUSY = false
	print(string.format("[Ascension] done in %.1fs", os.clock() - startT))
end

UserInputService.InputBegan:Connect(function(input, processed)
	if processed then
		return
	end
	if input.KeyCode == Enum.KeyCode.G then
		ascend()
	end
end)

task.delay(2.5, ascend)
print("ASCENSION ready")

]]

local ls = Instance.new("LocalScript")
ls.Name = "AscensionShow"
ls.Source = runtime
if sps then ls.Parent = sps end

print("ASCENSION جاهز — اضغط Play (F5) ثم G لإعادة التحول")

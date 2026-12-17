--!nocheck
-- CinematicShow: تشغيل الدخول السينمائي (يشتغل في LocalScript داخل StarterPlayerScripts)
local Players = game:GetService("Players")
local TweenService = game:GetService("TweenService")
local RunService = game:GetService("RunService")
local Lighting = game:GetService("Lighting")

local player = Players.LocalPlayer
local cam = workspace.CurrentCamera
local scene = workspace:WaitForChild("CinematicStage", 15)
if not scene then
	return
end

local hero = scene:WaitForChild("Hero")
local halo = scene:WaitForChild("Halo")
local core = scene:WaitForChild("Core")
local ringsFolder = scene:WaitForChild("Rings")
local beams = scene:WaitForChild("Beams")
local glow = scene:WaitForChild("GroundGlow")

-- ======================= واجهة العنوان =======================
local gui = Instance.new("ScreenGui")
gui.Name = "CinematicUI"
gui.IgnoreGuiInset = true
gui.ResetOnSpawn = false
gui.DisplayOrder = 50
gui.Parent = player:WaitForChild("PlayerGui")

local fade = Instance.new("Frame")
fade.Size = UDim2.fromScale(1, 1)
fade.BackgroundColor3 = Color3.new(0, 0, 0)
fade.BackgroundTransparency = 0
fade.BorderSizePixel = 0
fade.ZIndex = 10
fade.Parent = gui

local title = Instance.new("TextLabel")
title.AnchorPoint = Vector2.new(0.5, 0.5)
title.Position = UDim2.fromScale(0.5, 0.44)
title.Size = UDim2.fromScale(1, 0.16)
title.BackgroundTransparency = 1
title.Font = Enum.Font.GothamBlack
title.TextScaled = true
title.TextColor3 = Color3.fromRGB(255, 255, 255)
title.TextTransparency = 1
title.TextStrokeTransparency = 1
title.Text = "ANIME  CLASH"
title.ZIndex = 11
title.Parent = gui

local sub = Instance.new("TextLabel")
sub.AnchorPoint = Vector2.new(0.5, 0.5)
sub.Position = UDim2.fromScale(0.5, 0.56)
sub.Size = UDim2.fromScale(1, 0.05)
sub.BackgroundTransparency = 1
sub.Font = Enum.Font.GothamMedium
sub.TextScaled = true
sub.TextColor3 = Color3.fromRGB(180, 230, 255)
sub.TextTransparency = 1
sub.Text = "THE  ARENA  OPENS"
sub.ZIndex = 11
sub.Parent = gui

local flash = Instance.new("Frame")
flash.Size = UDim2.fromScale(1, 1)
flash.BackgroundColor3 = Color3.fromRGB(255, 255, 255)
flash.BackgroundTransparency = 1
flash.BorderSizePixel = 0
flash.ZIndex = 12
flash.Parent = gui

-- ======================= إعداد الكاميرا =======================
cam.CameraType = Enum.CameraType.Scriptable
local baseCF = CFrame.lookAt(Vector3.new(0, 6, 62), Vector3.new(0, 8, 0))
cam.CFrame = baseCF
cam.FieldOfView = 70

local shake = 0
local function makeRings()
	local function ring(radius, thickness, color, life, delay)
		task.delay(delay, function()
			local p = Instance.new("Part")
			p.Shape = Enum.PartType.Cylinder
			p.Anchored = true
			p.CanCollide = false
			p.CanQuery = false
			p.CanTouch = false
			p.Material = Enum.Material.Neon
			p.Color = color
			p.Transparency = 0.15
			p.Size = Vector3.new(thickness, 4, 4)
			p.CFrame = CFrame.new(Vector3.new(0, 1.2, 0)) * CFrame.Angles(0, 0, math.rad(90))
			p.Parent = scene
			local t = TweenService:Create(p, TweenInfo.new(life, Enum.EasingStyle.Quint, Enum.EasingDirection.Out), {
				Size = Vector3.new(thickness, radius * 2, radius * 2),
				Transparency = 1,
			})
			t:Play()
			task.delay(life + 0.1, function()
				p:Destroy()
			end)
		end)
	end
	for i = 1, 5 do
		ring(26 + i * 6, 0.8, Color3.fromRGB(140, 230, 255), 2.4, 1.6 + i * 0.35)
	end
	ring(40, 1.4, Color3.fromRGB(255, 220, 140), 3.0, 2.1)
end

local time = 0
local startClock = os.clock()
local sparks = core and core:FindFirstChildWhichIsA("ParticleEmitter")

RunService.RenderStepped:Connect(function(dt)
	time = time + dt
	local t = os.clock() - startClock

	-- اهتزاز الكاميرا
	local s = shake
	local jitter = CFrame.new(
		(math.noise(t * 6) * s),
		(math.noise(t * 6 + 100) * s),
		(math.noise(t * 6 + 200) * s)
	) * CFrame.Angles(0, 0, math.noise(t * 4) * s * 0.02)

	-- حركة مدارية بطيئة + دفعة داخل
	local orbit = math.rad(-18 + t * 3.2)
	local dist = 62 - math.min(t * 3.4, 34)
	local height = 6 + math.sin(t * 0.6) * 3 + math.min(t * 0.9, 9)
	local target = Vector3.new(0, 9 + math.min(t * 0.6, 6), 0)
	local pos = Vector3.new(math.sin(orbit) * dist, height, math.cos(orbit) * dist)
	cam.CFrame = CFrame.lookAt(pos, target) * jitter

	-- نبض الهالة والحلقة المركزية
	if halo then
		halo.CFrame = CFrame.new(halo.Position) * CFrame.Angles(0, math.rad(90), t * 0.6)
		local pulse = 1 + math.sin(t * 2.4) * 0.03
		halo.Size = Vector3.new(0.6, 34 * pulse, 34 * pulse)
	end
	if core then
		local pulse = 1 + math.sin(t * 5.2) * 0.12
		core.Size = Vector3.new(6, 6, 6) * pulse
	end
	if beams then
		for _, b in ipairs(beams:GetChildren()) do
			if b:IsA("BasePart") then
				local r = b:GetAttribute("radius") or 10
				local sp = b:GetAttribute("speed") or 1
				local a = t * sp
				b.CFrame = CFrame.new(Vector3.new(math.cos(a) * r, 1 + math.sin(t * 1.5 + r) * 1.2, math.sin(a) * r))
					* CFrame.Angles(0, -a, math.rad(18))
			end
		end
	end
	if glow then
		glow.Transparency = 0.35 + math.sin(t * 1.7) * 0.12
	end

	-- عدسة أوسع في البداية ثم أضيق (زوم سينمائي)
	if t < 4 then
		cam.FieldOfView = 74 - t * 4
	else
		cam.FieldOfView = 58 + math.sin(t) * 1.5
	end
end)

-- ======================= الخط الزمني =======================
task.spawn(function()
	-- 0.0 → 1.0 : ظهور من الظلام
	TweenService:Create(fade, TweenInfo.new(1.0), { BackgroundTransparency = 1 }):Play()
	task.wait(0.6)

	-- 1.6 : أول موجة صدمة + اهتزاز
	task.wait(1.0)
	shake = 0.6
	makeRings()
	TweenService:Create(cam, TweenInfo.new(0.6), { FieldOfView = 52 }):Play()
	task.delay(0.5, function()
		shake = 0
	end)

	-- 3.0 : وميض + تفعيل الجزيئات
	task.wait(1.4)
	flash.BackgroundTransparency = 0.0
	TweenService:Create(flash, TweenInfo.new(0.45), { BackgroundTransparency = 1 }):Play()
	if sparks then
		sparks.Enabled = true
		sparks:Emit(320)
	end
	shake = 1.2
	task.delay(0.35, function()
		shake = 0
	end)

	-- 4.2 : تكبير الإضاءة (بلوم)
	local bloom = Lighting:FindFirstChild("CinematicBloom")
	if bloom then
		TweenService:Create(bloom, TweenInfo.new(1.2), { Intensity = 2.4 }):Play()
	end
	local cc = Lighting:FindFirstChild("CinematicColor")
	if cc then
		TweenService:Create(cc, TweenInfo.new(1.2), { Saturation = 0.45, Contrast = 0.2 }):Play()
	end

	-- 6.0 : العنوان
	task.wait(1.8)
	title.TextTransparency = 1
	title.TextStrokeTransparency = 1
	sub.TextTransparency = 1
	TweenService:Create(title, TweenInfo.new(0.8, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), {
		TextTransparency = 0,
		TextStrokeTransparency = 0.55,
	}):Play()
	task.wait(0.5)
	TweenService:Create(sub, TweenInfo.new(0.8), { TextTransparency = 0.15 }):Play()
	flash.BackgroundTransparency = 0.55
	TweenService:Create(flash, TweenInfo.new(0.7), { BackgroundTransparency = 1 }):Play()

	-- 9.5 : ثبات ثم استعادة التحكم
	task.wait(3.4)
	TweenService:Create(title, TweenInfo.new(0.9), { TextTransparency = 1, TextStrokeTransparency = 1 }):Play()
	TweenService:Create(sub, TweenInfo.new(0.9), { TextTransparency = 1 }):Play()
	local cc2 = Lighting:FindFirstChild("CinematicColor")
	if cc2 then
		TweenService:Create(cc2, TweenInfo.new(1.5), { Saturation = 0.12, Contrast = 0.06 }):Play()
	end
	local bloom2 = Lighting:FindFirstChild("CinematicBloom")
	if bloom2 then
		TweenService:Create(bloom2, TweenInfo.new(1.5), { Intensity = 0.8 }):Play()
	end
	task.wait(1.0)
	TweenService:Create(fade, TweenInfo.new(0.8), { BackgroundTransparency = 0 }):Play()
	task.wait(0.9)
	cam.CameraType = Enum.CameraType.Custom
	gui:Destroy()
end)
